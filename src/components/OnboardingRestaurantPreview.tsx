'use client'

import { MapPin } from 'lucide-react'
import SourceRatingsBar from './SourceRatingsBar'
import AccoladesBadges from './AccoladesBadges'
import ScorePill from '@/components/ScorePill'
import { gastronomeScore } from '@/lib/score'
import type { Restaurant } from '@/types/database'

interface OnboardingRestaurantPreviewProps {
  restaurant: Restaurant
}

/**
 * Display-only restaurant preview card used ONLY within the onboarding flow.
 * Intentionally does NOT wrap in a Link or attach click handlers — users
 * must not be able to navigate away from /onboarding.
 */
export default function OnboardingRestaurantPreview({
  restaurant,
}: OnboardingRestaurantPreviewProps) {
  // Prefer the new `photo_urls[]` array (from enrichPlacesAndPhotos.ts)
  // over the legacy single-URL columns since those Google Places
  // photo-reference URLs frequently 403 once their API key rotates.
  const photoUrl =
    restaurant.photo_url ||
    (restaurant.photo_urls && restaurant.photo_urls[0]) ||
    restaurant.google_photo_url
  // The Gastronome Score is the namesake unified metric — the whole
  // point of the preview is to show a prospective user that we collapse
  // every source into one honest number. Returns null when no rating
  // source exists, in which case ScorePill renders nothing.
  const score = gastronomeScore(restaurant)
  // `james_beard_nominated` was dropped — check the winner flag only.
  // Nominee/finalist signals now live in `restaurant_jbf_history`.
  const hasAccolades =
    (restaurant.michelin_stars && restaurant.michelin_stars > 0) ||
    restaurant.james_beard_winner ||
    restaurant.eater_38

  return (
    <div
      role="presentation"
      className="overflow-hidden "
      style={{
        backgroundColor: 'var(--color-surface)',
        border: '1px solid var(--color-border)',
      }}
    >
      {photoUrl && (
        <div className="relative aspect-video bg-gray-100">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={photoUrl}
            alt=""
            loading="lazy"
            onError={(e) => {
              ;(e.currentTarget as HTMLImageElement).style.display = 'none'
            }}
            className="absolute inset-0 w-full h-full object-cover"
          />
          <span
            className="absolute top-2 left-2 px-2 py-0.5 backdrop-blur-sm text-white text-xs font-bold "
            style={{ backgroundColor: 'var(--color-action)', opacity: 0.9 }}
          >
            Preview
          </span>
          {score && (
            <span className="absolute top-2 right-2">
              <ScorePill score={score.score} size="sm" />
            </span>
          )}
        </div>
      )}
      <div className="p-4 space-y-2">
        <div className="flex items-start justify-between gap-2">
          <h4
            className="text-sm line-clamp-1"
            style={{ color: 'var(--color-text)', fontWeight: 500 }}
          >
            {restaurant.name}
          </h4>
          {/* When there's no photo to overlay onto, anchor the score
              inline next to the name so the namesake metric is always
              visible. */}
          {!photoUrl && score && (
            <span className="flex-shrink-0">
              <ScorePill score={score.score} size="sm" />
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {restaurant.cuisine && restaurant.cuisine !== 'Restaurant' && (
            <span
              className="px-1.5 py-0.5 text-xs"
              style={{
                backgroundColor: 'var(--color-background)',
                color: 'var(--color-accent)',
                fontWeight: 500,
              }}
            >
              {restaurant.cuisine}
            </span>
          )}
          <span
            className="flex items-center gap-0.5 text-xs"
            style={{ color: 'var(--color-text-secondary)' }}
          >
            <MapPin size={10} />
            {restaurant.neighborhood || restaurant.city}
          </span>
        </div>

        {hasAccolades && (
          <AccoladesBadges restaurant={restaurant} maxBadges={2} />
        )}

        <SourceRatingsBar restaurant={restaurant} compact />
      </div>
    </div>
  )
}
