import { Suspense } from 'react'
import DiscoverShell, { DiscoverShellFallback } from '@/components/discover/DiscoverShell'
import { getChosenCity } from '@/lib/chosenCity'
import { DEFAULT_CITY } from '@/lib/city'

/**
 * /discover. Reading the city cookie also makes this page render per request,
 * which it needs: when it was prerendered, opening a link that already had
 * ?city= or ?q= left Next.js ignoring every later change to them, so search,
 * the Map button and the city switcher all did nothing.
 */
export default async function DiscoverPage() {
  const city = (await getChosenCity()) ?? DEFAULT_CITY
  return (
    <Suspense fallback={<DiscoverShellFallback />}>
      <DiscoverShell defaultCity={city} />
    </Suspense>
  )
}
