import Link from 'next/link'
import Logo from '@/components/Logo'

const LINKS = [
  { href: '/discover', label: 'Discover' },
  { href: '/checklists', label: 'Lists' },
  { href: '/recent', label: "What's new" },
  { href: '/community', label: 'Community' },
  { href: '/privacy', label: 'Privacy' },
  { href: '/terms', label: 'Terms' },
]

export default function Footer() {
  return (
    <footer
      className="on-ink pb-20 md:pb-0"
      style={{ backgroundColor: 'var(--color-ink)', color: 'var(--color-on-ink)' }}
    >
      <div className="max-w-7xl mx-auto px-6 lg:px-8 py-10 flex flex-col gap-8 md:flex-row md:items-end md:justify-between">
        <div>
          <Logo on="ink" />
          <p className="mt-3 max-w-xs">What people order, and what everyone thinks of it.</p>
        </div>
        <div>
          <ul className="flex flex-wrap gap-x-6">
            {LINKS.map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  className="inline-flex items-center min-h-[44px] font-semibold text-white hover:underline underline-offset-4"
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-sm md:text-right">
            &copy; {new Date().getFullYear()} Gastronome
          </p>
        </div>
      </div>
    </footer>
  )
}
