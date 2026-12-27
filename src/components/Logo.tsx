/** The skyline with a bite out of it. The bite is a real gap, for any ground. */
export function LogoMark({ size = 34, on = 'sky' }: { size?: number; on?: 'sky' | 'ink' }) {
  return (
    <svg viewBox="0 0 40 36" height={size} aria-hidden="true">
      <path
        d="M0 14H9V36H0Z M12 4H25V7.92A6.4 6.4 0 0 0 25 20.08V36H12Z M28 18H40V36H28Z"
        fill={on === 'sky' ? 'var(--color-ink)' : 'var(--color-sky)'}
      />
      <path
        d="M25 7.07A7 7 0 1 0 25 20.93V20.08A6.4 6.4 0 0 1 25 7.92Z"
        fill={on === 'sky' ? 'var(--color-crust)' : 'var(--color-crumb)'}
      />
    </svg>
  )
}

export default function Logo({ on = 'sky' }: { on?: 'sky' | 'ink' }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <LogoMark on={on} />
      <span
        className="display text-[30px]"
        style={{ color: on === 'sky' ? 'var(--color-ink)' : '#fff' }}
      >
        Gastronome
      </span>
    </span>
  )
}
