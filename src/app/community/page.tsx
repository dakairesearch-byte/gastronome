'use client'

import PageHeader from '@/components/PageHeader'
import { useState } from 'react'

// Mirror of the server validation (src/app/api/waitlist/route.ts). Kept
// permissive on purpose — just enough to catch the obvious typos before a
// round trip.
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

type Status = 'idle' | 'loading' | 'success' | 'error'

function WaitlistForm() {
  const [email, setEmail] = useState('')
  const [status, setStatus] = useState<Status>('idle')
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (status === 'loading') return

    const trimmed = email.trim()
    if (!EMAIL_RE.test(trimmed)) {
      setStatus('error')
      setErrorMsg('Please enter a valid email address.')
      return
    }

    setStatus('loading')
    setErrorMsg(null)

    try {
      const res = await fetch('/api/waitlist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: trimmed }),
      })

      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as
          | { error?: string }
          | null
        setStatus('error')
        setErrorMsg(data?.error ?? 'Something went wrong. Please try again.')
        return
      }

      setStatus('success')
    } catch {
      setStatus('error')
      setErrorMsg('Something went wrong. Please try again.')
    }
  }

  if (status === 'success') {
    return (
      <p
        role="status"
        className="text-lg font-semibold"
      >
        You&rsquo;re on the list &mdash; we&rsquo;ll email you when we launch.
      </p>
    )
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="w-full max-w-md flex flex-col gap-3"
    >
      <div className="flex flex-col sm:flex-row gap-3">
        <input
          type="email"
          inputMode="email"
          autoComplete="email"
          placeholder="you@example.com"
          aria-label="Email address"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value)
            if (status === 'error') {
              setStatus('idle')
              setErrorMsg(null)
            }
          }}
          disabled={status === 'loading'}
          className="flex-1 px-4 h-14"
          style={{ backgroundColor: 'var(--color-surface)' }}
        />
        <button
          type="submit"
          disabled={status === 'loading'}
          className="action-cta px-6 h-14 font-bold disabled:opacity-60"
        >
          {status === 'loading' ? 'Joining…' : 'Tell me'}
        </button>
      </div>

      {status === 'error' && errorMsg && (
        <p
          role="alert"
          className="font-semibold"
        >
          {errorMsg}
        </p>
      )}
    </form>
  )
}

export default function CommunityPage() {
  return (
    <PageHeader
        title="Community opens soon"
        intro="A place to compare what you ate with people who care as much as you do. Leave your email and we'll write when it opens."
      >
        <WaitlistForm />
      </PageHeader>
  )
}
