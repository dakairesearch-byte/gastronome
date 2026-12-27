'use client'

import { useEffect } from 'react'
import PageHeader from '@/components/PageHeader'

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    console.error(error)
    // Report to Sentry if configured. Defensive: no-op when the DSN is
    // unset or @sentry/nextjs isn't installed, and never throws.
    if (process.env.NEXT_PUBLIC_SENTRY_DSN) {
      const moduleName = '@sentry/nextjs'
      import(/* webpackIgnore: true */ moduleName)
        .then((Sentry) => Sentry.captureException(error))
        .catch(() => {})
    }
  }, [error])

  return (
    <PageHeader title="Something broke" intro="That's on us. Trying again often works.">
      <button type="button" onClick={reset} className="action-cta px-6 min-h-[48px] font-bold">
        Try again
      </button>
    </PageHeader>
  )
}
