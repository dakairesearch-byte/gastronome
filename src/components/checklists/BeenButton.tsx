'use client'

import { useState, useTransition } from 'react'
import { Check } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { markBeen, unmarkBeen } from '@/lib/been'
import { openSignInModal } from '@/components/auth/SignInModalHost'
import { useAuthUser } from '@/lib/hooks/useAuthUser'

interface BeenButtonProps {
  restaurantId: string
  /** Whether this restaurant is already in the user's Been list */
  initialTried: boolean
  /** Called with the new state once it is saved */
  onToggle?: (tried: boolean) => void
}

/**
 * Tick a restaurant off a checklist, or untick one ticked by mistake.
 *
 * A tick is a "been there" with no rating. Once the visitor has rated the
 * place, unticking is refused, because it would delete their rating.
 * Anonymous visitors are asked to sign in.
 */
export default function BeenButton({
  restaurantId,
  initialTried,
  onToggle,
}: BeenButtonProps) {
  const user = useAuthUser()
  const [tried, setTried] = useState(initialTried)
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)

  const handleClick = () => {
    if (!user) {
      openSignInModal({ mode: 'signin' })
      return
    }
    startTransition(async () => {
      const supabase = createClient()
      const problem = tried
        ? await unmarkBeen(supabase, user.id, restaurantId)
        : await markBeen(supabase, restaurantId)
      setError(problem)
      if (problem) return
      setTried(!tried)
      onToggle?.(!tried)
    })
  }

  const label = !user ? 'Sign in to track' : tried ? 'Been here, tap to undo' : 'Mark as tried'

  return (
    <div className="relative flex-shrink-0">
      <button
        type="button"
        onClick={handleClick}
        disabled={isPending}
        aria-label={label}
        aria-pressed={tried}
        title={label}
        className="inline-flex items-center justify-center w-11 h-11 rounded-full border transition-colors hover:border-[var(--color-action)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-40"
        style={{
          borderColor: tried ? 'transparent' : 'var(--color-border)',
          backgroundColor: tried
            ? 'color-mix(in srgb, var(--color-action) 12%, transparent)'
            : 'var(--color-surface)',
        }}
      >
        <Check
          size={18}
          strokeWidth={tried ? 2.5 : 1.5}
          style={{ color: tried ? 'var(--color-action)' : 'var(--color-text-secondary)' }}
          aria-hidden="true"
        />
      </button>
      {error && (
        <span
          role="alert"
          className="absolute left-0 top-full mt-1 text-xs whitespace-nowrap rounded px-2 py-1 shadow-md"
          style={{
            backgroundColor: 'var(--color-surface)',
            color: '#dc2626',
            border: '1px solid var(--color-border)',
            zIndex: 10,
          }}
        >
          {error}
        </span>
      )}
    </div>
  )
}
