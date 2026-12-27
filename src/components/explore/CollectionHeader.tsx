import Link from 'next/link'

/** The band at the top of a ready-made list. */
export default function CollectionHeader({
  title,
  description,
  count,
  rankBasis,
  clearHref,
  countUnit = 'places',
  locality,
}: {
  title: string
  description: string
  /** Results in the active city. */
  count: number
  /** What the order means, such as "Ranked by Gastronome Score". */
  rankBasis: string
  /** Where "All lists" goes. */
  clearHref?: string
  countUnit?: string
  locality?: string
}) {
  return (
    <header className="px-6 py-8 sm:px-10 sm:py-10" style={{ backgroundColor: 'var(--color-sky)' }}>
      <h2 className="text-5xl sm:text-6xl !font-black">{title}</h2>
      <p className="mt-3 max-w-2xl text-lg">{description}</p>
      <p className="mt-4 flex flex-wrap items-center gap-x-5 font-semibold">
        <span>
          {count.toLocaleString()} {countUnit}
          {locality && ` in ${locality}`}
        </span>
        <span>{rankBasis}</span>
        {clearHref && (
          <Link
            href={clearHref}
            className="inline-flex items-center min-h-[44px] underline underline-offset-4"
          >
            All lists
          </Link>
        )}
      </p>
    </header>
  )
}
