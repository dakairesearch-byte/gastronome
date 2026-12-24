'use client'

import { useState, useEffect, useCallback } from 'react'
import { Heart, Eye, Play, SlidersHorizontal, Music2, Camera } from 'lucide-react'
import type { RestaurantVideo } from '@/types/database'
import VideoEmbed from './VideoEmbed'
import { formatCount } from '@/lib/format'

/**
 * Derives a public preview image URL for a video when our cached
 * `thumbnail_url` is missing (which is common for Instagram Reels because
 * IG's CDN URLs are short-lived and our scraped values often expire).
 *
 * Instagram serves a permanent cover image at `/{p|reel}/{shortcode}/media/?size=l`
 * that doesn't require auth and is safe to embed in <img>.
 *
 * TikTok has no equivalent unauthenticated image URL, so we still fall
 * back to the gradient + caption tile for missing TikTok thumbs.
 */
// Instagram shortcodes are URL-path-safe tokens (alphanumerics plus `-`/`_`).
// A malformed value (e.g. a full URL stored in the column) would produce a
// broken /media/ URL; validate before deriving so we fall through to the
// gradient tile rather than requesting garbage.
function isValidShortcode(id: string | null | undefined): id is string {
  return !!id && /^[A-Za-z0-9_-]+$/.test(id)
}

function derivePublicThumb(video: RestaurantVideo): string | null {
  if (video.platform === 'instagram' && isValidShortcode(video.video_id)) {
    return `https://www.instagram.com/p/${video.video_id}/media/?size=l`
  }
  return null
}

function VideoThumbnail({ video }: { video: RestaurantVideo }) {
  // We track two URLs: the primary one we'd like to show, and a fallback
  // we use if the primary fails (e.g., expired CDN URL).
  const primarySrc = video.thumbnail_url || derivePublicThumb(video)
  const fallbackSrc =
    video.thumbnail_url && video.thumbnail_url !== derivePublicThumb(video)
      ? derivePublicThumb(video)
      : null

  const [src, setSrc] = useState<string | null>(primarySrc)
  const [triedFallback, setTriedFallback] = useState(false)
  const [failed, setFailed] = useState(false)

  const showFallback = !src || failed

  if (showFallback) {
    const isTikTok = video.platform === 'tiktok'
    const gradient = isTikTok
      ? 'bg-gradient-to-br from-gray-900 via-gray-900 to-black'
      : 'bg-gradient-to-br from-pink-500 via-rose-500 to-orange-500'
    const Icon = isTikTok ? Music2 : Camera
    return (
      <div className={`absolute inset-0 ${gradient} flex flex-col justify-between p-3 text-white`}>
        <div className="flex items-center justify-between">
          <Icon size={20} className="drop-shadow" />
          <span className="px-1.5 py-0.5 bg-white/15 backdrop-blur-sm rounded text-[10px] font-bold uppercase tracking-wide">
            {video.platform}
          </span>
        </div>
        <div className="space-y-1">
          {video.author_username && (
            <p className="text-xs font-semibold opacity-90 truncate">
              @{video.author_username}
            </p>
          )}
          {video.caption && (
            <p className="text-[11px] opacity-80 line-clamp-2 leading-snug">
              {video.caption}
            </p>
          )}
        </div>
      </div>
    )
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src!}
      alt={video.caption || 'Video thumbnail'}
      // Instagram's `/media/?size=l` 302-redirects to a CDN URL on a
      // different origin; setting referrerPolicy avoids edge cases where
      // the request is dropped due to a referrer-restriction.
      referrerPolicy="no-referrer"
      loading="lazy"
      onError={() => {
        // Try the IG public-cover fallback once before giving up.
        if (!triedFallback && fallbackSrc) {
          setTriedFallback(true)
          setSrc(fallbackSrc)
        } else {
          setFailed(true)
        }
      }}
      className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
    />
  )
}

type Platform = 'all' | 'tiktok' | 'instagram'
type SortOption = 'most_liked' | 'most_viewed' | 'newest'

interface VideoGalleryProps {
  restaurantId: string
}

export default function VideoGallery({ restaurantId }: VideoGalleryProps) {
  const [videos, setVideos] = useState<RestaurantVideo[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [platform, setPlatform] = useState<Platform>('all')
  const [sortBy, setSortBy] = useState<SortOption>('most_liked')
  const [selectedVideo, setSelectedVideo] = useState<RestaurantVideo | null>(null)

  useEffect(() => {
    let alive = true
    const controller = new AbortController()
    async function fetchVideos() {
      setLoading(true)
      setError(null)
      try {
        const res = await fetch(
          `/api/restaurants/videos?restaurantId=${encodeURIComponent(restaurantId)}`,
          { signal: controller.signal },
        )
        if (!res.ok) throw new Error('Failed to fetch videos')
        const data = await res.json()
        if (!alive) return
        // The endpoint may return an error object instead of an array; guard
        // so the later .filter/.sort can't throw on a non-array payload.
        setVideos(Array.isArray(data) ? data : [])
      } catch (err) {
        if (!alive) return
        if ((err as Error)?.name === 'AbortError') return
        setError(err instanceof Error ? err.message : 'Failed to load videos')
      } finally {
        if (alive) setLoading(false)
      }
    }
    fetchVideos()
    return () => {
      alive = false
      controller.abort()
    }
  }, [restaurantId])

  const handleCloseModal = useCallback(() => {
    setSelectedVideo(null)
  }, [])

  // Handle escape key to close modal
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setSelectedVideo(null)
    }
    if (selectedVideo) {
      document.addEventListener('keydown', handleKeyDown)
      return () => document.removeEventListener('keydown', handleKeyDown)
    }
  }, [selectedVideo])

  // Lock body scroll while the modal is open. Without this the page keeps
  // scrolling behind the fixed overlay (wheel/touch events fall through once
  // the embed iframe area is passed), which detaches the modal from the tile
  // the user opened. Restore the previous inline value on close/unmount.
  useEffect(() => {
    if (!selectedVideo) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prevOverflow
    }
  }, [selectedVideo])

  // Filter and sort
  const filteredVideos = videos
    .filter((v) => platform === 'all' || v.platform === platform)
    .sort((a, b) => {
      switch (sortBy) {
        case 'most_liked':
          // Counts are nominally non-null in the schema, but scraped rows
          // can arrive null; coalesce so the subtraction never yields NaN
          // (which scrambles the sort order).
          return (b.like_count ?? 0) - (a.like_count ?? 0)
        case 'most_viewed':
          return (b.view_count ?? 0) - (a.view_count ?? 0)
        case 'newest':
          // posted_at is NULL for discovery-sweep rows and created_at is
          // nullable in the generated types; coalesce to epoch 0 so rows
          // with no usable date sort last instead of producing a type error
          // (string | null is not a valid Date constructor arg).
          return (
            new Date(b.posted_at ?? b.created_at ?? 0).getTime() -
            new Date(a.posted_at ?? a.created_at ?? 0).getTime()
          )
        default:
          return 0
      }
    })

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-8 bg-gray-100 rounded-lg w-48 animate-pulse" />
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 md:gap-6">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="aspect-[9/16] max-h-[420px] bg-gray-100 rounded-xl animate-pulse" />
          ))}
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="text-center py-8 text-gray-500">
        <p>{error}</p>
      </div>
    )
  }

  if (videos.length === 0) {
    return (
      <div className="py-10 text-center border border-dashed border-gray-200 rounded-xl bg-gray-50">
        <div className="inline-flex items-center justify-center w-14 h-14 rounded-full bg-gray-100 mb-4">
          <Play className="h-6 w-6 text-gray-400" />
        </div>
        <h3 className="text-base font-semibold text-gray-700 mb-1">
          No social videos yet
        </h3>
        <p className="text-sm text-gray-500 max-w-xs mx-auto">
          We&apos;re tracking TikTok and Instagram for this restaurant. Videos will appear here as they&apos;re discovered.
        </p>
      </div>
    )
  }

  const tabs: { value: Platform; label: string }[] = [
    { value: 'all', label: 'All' },
    { value: 'tiktok', label: 'TikTok' },
    { value: 'instagram', label: 'Instagram' },
  ]

  const sortOptions: { value: SortOption; label: string }[] = [
    { value: 'most_liked', label: 'Most Liked' },
    { value: 'most_viewed', label: 'Most Viewed' },
    { value: 'newest', label: 'Newest' },
  ]

  return (
    <div className="space-y-4">
      {/* Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Platform tabs */}
        <div className="flex items-center bg-gray-100 rounded-lg p-1">
          {tabs.map((tab) => (
            <button
              key={tab.value}
              onClick={() => setPlatform(tab.value)}
              className={`px-3 py-1.5 text-sm font-medium rounded-md transition-colors ${
                platform === tab.value
                  ? 'bg-white text-[var(--color-action)] shadow-sm'
                  : 'text-gray-500 hover:text-gray-700'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Sort */}
        <div className="flex items-center gap-1.5">
          <SlidersHorizontal size={14} className="text-gray-400" />
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortOption)}
            className="text-sm text-gray-600 bg-transparent border-none outline-none cursor-pointer font-medium"
          >
            {sortOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Video grid — TikTok and Instagram Reels are both 9:16, so the tile
          aspect matches the source video on every breakpoint to avoid the
          letterbox/crop-jump that happened with the old per-breakpoint
          aspect ratios. max-h cap keeps a single mobile tile from eating the
          whole viewport. */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 md:gap-6 max-w-6xl">
        {filteredVideos.map((video) => (
          <button
            key={video.id}
            onClick={() => setSelectedVideo(video)}
            className="group relative aspect-[9/16] max-h-[420px] rounded-xl overflow-hidden bg-gray-100 text-left"
          >
            <VideoThumbnail video={video} />
            <div className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-transparent pointer-events-none" />

            {/* Overlay on hover */}
            <div className="absolute inset-0 bg-black/0 group-hover:bg-black/40 transition-colors duration-200" />

            {/* Play icon center */}
            <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
              <div className="w-12 h-12 bg-white/90 rounded-full flex items-center justify-center shadow-lg">
                <Play size={20} className="text-gray-900 ml-0.5" />
              </div>
            </div>

            {/* Platform badge */}
            <span className="absolute top-2 left-2 px-2 py-0.5 bg-black/50 backdrop-blur-sm rounded-md text-xs text-white font-medium uppercase">
              {video.platform}
            </span>

            {/* Bottom info */}
            <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/70 to-transparent p-3 pt-8">
              {video.caption && (
                <p className="text-white text-xs line-clamp-2 mb-1.5">{video.caption}</p>
              )}
              <div className="flex items-center gap-3 text-white/80 text-xs">
                {/* Counts are nullable in the generated row type; coalesce so
                    null reads as 0 (hidden) instead of a strict-null type
                    error. Zero counts stay hidden — sweep rows arrive with
                    view_count 0, which would otherwise read as dead content. */}
                {(video.like_count ?? 0) > 0 && (
                  <span className="flex items-center gap-1">
                    <Heart size={12} />
                    {formatCount(video.like_count)}
                  </span>
                )}
                {(video.view_count ?? 0) > 0 && (
                  <span className="flex items-center gap-1">
                    <Eye size={12} />
                    {formatCount(video.view_count)}
                  </span>
                )}
              </div>
            </div>
          </button>
        ))}
      </div>

      {filteredVideos.length === 0 && (
        <div className="text-center py-8 text-gray-400 text-sm">
          No {platform !== 'all' ? platform : ''} videos found
        </div>
      )}

      {/* Modal overlay */}
      {selectedVideo && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) handleCloseModal()
          }}
        >
          <div className="max-h-[90vh] overflow-y-auto">
            <VideoEmbed video={selectedVideo} onClose={handleCloseModal} />
          </div>
        </div>
      )}
    </div>
  )
}
