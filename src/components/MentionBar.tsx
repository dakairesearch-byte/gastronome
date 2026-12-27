/** How often a dish is mentioned, as a bar against the most mentioned one. */
export default function MentionBar({ mentions, most }: { mentions: number; most: number }) {
  if (mentions === 0) return <p className="mt-1 text-sm">On the menu</p>
  return (
    <p className="flex items-center gap-2.5 mt-2 text-sm">
      <span
        aria-hidden="true"
        className="h-2.5"
        style={{
          width: `${Math.max(2, (mentions / most) * 60)}%`,
          backgroundColor: 'var(--color-ink)',
        }}
      />
      {mentions.toLocaleString()} {mentions === 1 ? 'mention' : 'mentions'}
    </p>
  )
}
