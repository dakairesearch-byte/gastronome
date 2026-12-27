import Link from 'next/link'
import PageHeader from '@/components/PageHeader'

export default function NotFound() {
  return (
    <PageHeader title="This page has left the building" intro="It moved, or it never existed.">
      <Link
        href="/discover"
        className="action-cta inline-flex items-center px-6 min-h-[48px] font-bold"
      >
        Find something to eat
      </Link>
    </PageHeader>
  )
}
