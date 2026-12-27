import Link from 'next/link'
import type { ChecklistMeta } from '@/lib/checklists'

/** One award list: its name, how many places, and how many you have tried. */
export default function ChecklistCard({
  meta,
  total,
  tried,
}: {
  meta: ChecklistMeta
  total: number
  /** null for a visitor who is not signed in */
  tried: number | null
}) {
  return (
    <Link
      href={`/checklists/${meta.slug}`}
      className="flex h-full flex-col justify-between gap-5 p-5 hover:bg-[var(--color-sky)]"
      style={{ backgroundColor: 'var(--color-sky-soft)' }}
    >
      <span className="flex items-start justify-between gap-4">
        <span>
          <span className="display block text-3xl">{meta.name}</span>
          <span className="mt-2 block">{meta.subtitle}</span>
        </span>
        <span className="display text-4xl">
          {total}
          <span className="sr-only"> places</span>
        </span>
      </span>
      {tried !== null && (
        <span className="block">
          <span className="block h-2.5 bg-white" aria-hidden="true">
            <span
              className="block h-full"
              style={{ width: `${(tried / total) * 100}%`, backgroundColor: 'var(--color-ink)' }}
            />
          </span>
          <span className="mt-1.5 block font-semibold">
            {tried === total ? 'All tried' : `${tried} tried`}
          </span>
        </span>
      )}
    </Link>
  )
}
