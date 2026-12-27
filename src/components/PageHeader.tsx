import type { ReactNode } from 'react'
import Breadcrumb, { type Crumb } from '@/components/Breadcrumb'

/** The sky at the top of every page, with the page's name on it. */
export default function PageHeader({
  title,
  intro,
  crumbs,
  children,
}: {
  title: string
  intro?: ReactNode
  /** Where the page sits, without the page itself. */
  crumbs?: Crumb[]
  children?: ReactNode
}) {
  return (
    <header style={{ backgroundColor: 'var(--color-sky)' }}>
      <div className="max-w-7xl mx-auto px-6 lg:px-8 pt-4 pb-9 lg:pb-12">
        {crumbs && <Breadcrumb crumbs={[...crumbs, { label: title }]} />}
        <h1 className="mt-4 text-5xl sm:text-6xl lg:text-7xl leading-[0.95]">{title}</h1>
        {intro && <p className="mt-3 text-lg max-w-2xl">{intro}</p>}
        {children && <div className="mt-6">{children}</div>}
      </div>
    </header>
  )
}
