'use client'

import { openSignInModal } from '@/components/auth/SignInModalHost'

/** Asks a signed-out visitor to sign in before ticking off a list. */
export default function SignInNudgeClient({ total }: { total: number }) {
  return (
    <button
      type="button"
      onClick={() => openSignInModal({ mode: 'signin' })}
      className="action-cta px-6 min-h-[48px] font-bold"
    >
      Sign in to tick off all {total}
    </button>
  )
}
