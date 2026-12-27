'use client'

import { useState } from 'react'
import Link from 'next/link'
import AccoladesBadges from './AccoladesBadges'
import BookmarkButton from './BookmarkButton'
import DishSkyline from './skyline/DishSkyline'
import { useDishes } from '@/lib/hooks/useDishes'
import { describeRestaurant, isStockFallbackPhoto } from '@/lib/restaurant'
import { gastronomeScore } from '@/lib/score'
import type { Restaurant } from '@/types/database'

/** Tower and band heights, fixed so a row of cards lines up as dishes load. */
const TOWER_HEIGHT = 92
const BAND_HEIGHT = 168

type TasteHint = Pick<Restaurant, 'cuisine' | 'city' | 'price_range' | 'michelin_stars'>

interface RestaurantCardProps {
  restaurant: Restaurant
  /** `compact` has a small photo beside the name, `hero` a wide one above it. */
  variant?: 'compact' | 'hero'
  onOpen?: () => void
  /** Passed on to the taste profile when the restaurant is saved. */
  tasteHint?: TasteHint
}

function realPhoto(r: Restaurant): string | null {
  const photo = r.photo_url || r.photo_urls?.[0] || r.google_photo_url || null
  return isStockFallbackPhoto(photo) ? null : photo
}

/** The photo, or the restaurant's initial on a plain ground when there is none. */
function Photo({ restaurant, className }: { restaurant: Restaurant; className: string }) {
  const [failed, setFailed] = useState(false)
  const src = failed ? null : realPhoto(restaurant)
  return (
    <div
      className={`overflow-hidden flex items-center justify-center ${className}`}
      style={{ backgroundColor: 'var(--color-sky-soft)' }}
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt=""
          loading="lazy"
          className="w-full h-full object-cover"
          onError={() => setFailed(true)}
        />
      ) : (
        <span
          aria-hidden="true"
          className="display text-5xl"
        >
          {restaurant.name.charAt(0).toUpperCase()}
        </span>
      )}
    </div>
  )
}

export default function RestaurantCard({
  restaurant,
  variant = 'compact',
  onOpen,
  tasteHint,
}: RestaurantCardProps) {
  const dishes = useDishes(restaurant.id)
  const score = gastronomeScore(restaurant)
  const isHero = variant === 'hero'

  return (
    <article
      className="relative flex flex-col h-full hover:shadow-[var(--shadow-2)]"
      style={{ backgroundColor: 'var(--color-surface)', boxShadow: 'var(--shadow-1)' }}
    >
      {/* Covers the card, so all of it opens the restaurant. Links and buttons
          further down sit above it. */}
      <Link
        href={`/restaurants/${restaurant.id}`}
        className="absolute inset-0 z-[1]"
        aria-label={restaurant.name}
        onClick={onOpen}
      />

      {isHero && <Photo restaurant={restaurant} className="aspect-[16/9]" />}

      <div className="flex gap-3.5 p-4 pb-3">
        {!isHero && <Photo restaurant={restaurant} className="w-[88px] h-[88px] flex-shrink-0" />}
        <div className="flex-1 min-w-0">
          <h3 className="text-[26px] leading-none line-clamp-2" title={restaurant.name}>
            {restaurant.name}
          </h3>
          <p className="mt-1.5 leading-snug" style={{ color: 'var(--color-text-secondary)' }}>
            {describeRestaurant(restaurant)}
          </p>
          <p className="mt-0.5 text-sm" style={{ color: 'var(--color-text-secondary)' }}>
            {score
              ? score.breakdown.map((s) => `${s.source} ${s.native.toFixed(1)}`).join(', ')
              : 'No ratings yet'}
          </p>
        </div>
        {score && (
          <p
            className="display flex-shrink-0 text-[52px]"
          >
            <span className="sr-only">Gastronome Score </span>
            {score.score.toFixed(1)}
          </p>
        )}
      </div>

      <div className="relative z-[2] mt-auto flex items-center justify-between gap-3 px-4 pb-3 pointer-events-none">
        <div className="pointer-events-auto">
          <AccoladesBadges restaurant={restaurant} maxBadges={1} linked />
        </div>
        <div className="pointer-events-auto -mr-1.5">
          <BookmarkButton restaurantId={restaurant.id} variant="card" tasteHint={tasteHint} />
        </div>
      </div>

      <div
        className="flex flex-col justify-end"
        style={{
          height: BAND_HEIGHT,
          backgroundColor: dishes?.length ? 'var(--color-sky)' : 'var(--color-sky-soft)',
        }}
      >
        {dishes && dishes.length > 0 && <DishSkyline dishes={dishes} height={TOWER_HEIGHT} />}
        {dishes?.length === 0 && (
          <p className="p-4 text-sm" style={{ color: 'var(--color-text-secondary)' }}>
            No dishes counted here yet.
          </p>
        )}
      </div>
    </article>
  )
}
