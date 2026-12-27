import Link from 'next/link'
import { ChevronRight } from 'lucide-react'

export interface Crumb {
  label: string
  /** Omit href on the final (current-page) crumb. */
  href?: string
}

/**
 * Where this page sits. The last crumb is the page itself. Stays on one line:
 * on a phone the page name gives way first, since the heading repeats it.
 */
export default function Breadcrumb({ crumbs }: { crumbs: Crumb[] }) {
  if (crumbs.length === 0) return null
  return (
    <nav aria-label="Breadcrumb">
      <ol className="flex items-center gap-1.5 text-sm font-semibold">
        {crumbs.map((c, i) => {
          const isLast = i === crumbs.length - 1
          return (
            <li key={`${c.label}-${i}`} className={`flex items-center gap-1.5 ${isLast ? 'min-w-0' : 'flex-shrink-0'}`}>
              {c.href && !isLast ? (
                <Link
                  href={c.href}
                  className="inline-flex items-center min-h-[44px] underline-offset-4 hover:underline"
                >
                  {c.label}
                </Link>
              ) : (
                <span aria-current={isLast ? 'page' : undefined} className="truncate font-normal">
                  {c.label}
                </span>
              )}
              {!isLast && <ChevronRight size={14} aria-hidden="true" />}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
