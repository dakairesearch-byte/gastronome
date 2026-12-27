import Link from 'next/link'
import { LucideIcon } from 'lucide-react'

interface EmptyStateProps {
  icon: LucideIcon
  title: string
  description: string
  ctaText?: string
  ctaHref?: string
  /**
   * Optional click handler for the CTA. When provided (and ctaHref is not),
   * the CTA renders as a button instead of a link — useful for in-page
   * actions like "Reset filters".
   */
  onCtaClick?: () => void
  /**
   * Optional secondary CTA — sits next to the primary one. Common pairing
   * is primary="Reset filters" + secondary="Browse all restaurants" so
   * users always have at least one path out of a dead-end state.
   * Sweep v2 empty-states P1: "Mutually exclusive CTAs on no-results".
   */
  secondaryCtaText?: string
  secondaryCtaHref?: string
  onSecondaryCtaClick?: () => void
}

export default function EmptyState({
  icon: Icon,
  title,
  description,
  ctaText,
  ctaHref,
  onCtaClick,
  secondaryCtaText,
  secondaryCtaHref,
  onSecondaryCtaClick,
}: EmptyStateProps) {
  const ctaClass = 'inline-flex items-center px-6 min-h-[48px] font-bold action-cta'
  const secondaryClass = 'inline-flex items-center min-h-[48px] font-bold underline underline-offset-4'
  return (
    <div className="px-6 py-12 sm:px-10" style={{ backgroundColor: 'var(--color-sky-soft)' }}>
      <Icon size={32} aria-hidden="true" style={{ color: 'var(--color-crumb)' }} />
      <h2 className="mt-3 text-4xl">{title}</h2>
      <p className="mt-2 mb-6 max-w-lg text-lg">{description}</p>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        {ctaText && ctaHref && (
          <Link href={ctaHref} className={ctaClass}>
            {ctaText}
          </Link>
        )}
        {ctaText && !ctaHref && onCtaClick && (
          <button type="button" onClick={onCtaClick} className={ctaClass}>
            {ctaText}
          </button>
        )}
        {secondaryCtaText && secondaryCtaHref && (
          <Link href={secondaryCtaHref} className={secondaryClass}>
            {secondaryCtaText}
          </Link>
        )}
        {secondaryCtaText && !secondaryCtaHref && onSecondaryCtaClick && (
          <button type="button" onClick={onSecondaryCtaClick} className={secondaryClass}>
            {secondaryCtaText}
          </button>
        )}
      </div>
    </div>
  )
}
