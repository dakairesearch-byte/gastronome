/** The score as a small ink tag, for rows and map pins. Cards show it large. */
export default function ScorePill({
  score,
  size = 'sm',
}: {
  score: number | null
  size?: 'sm' | 'md'
}) {
  if (score == null) return null
  return (
    <span
      className={`display inline-block ${size === 'md' ? 'px-2.5 py-1.5 text-3xl' : 'px-2 py-1 text-xl'}`}
      style={{
        backgroundColor: 'var(--color-ink)',
        color: 'var(--color-sky)',
      }}
    >
      <span className="sr-only">Gastronome Score </span>
      {score.toFixed(1)}
    </span>
  )
}
