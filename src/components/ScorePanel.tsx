import type { GastronomeScore } from '@/lib/score'
import { computeVerdict } from '@/lib/verdict'

/** One sentence on whether the ratings agree. */
function verdict(score: GastronomeScore): string {
  const { tier } = computeVerdict(score.breakdown)
  switch (tier.kind) {
    case 'single':
      return `Only ${score.breakdown[0].source} has rated it so far`
    case 'unanimous':
      return 'The sources agree on this one'
    case 'broad':
      return 'The sources mostly agree'
    case 'contested':
      return `${tier.highSource} likes it more than ${tier.lowSource} does`
  }
}

/** The score, what went into it, and whether the sources agree. */
export default function ScorePanel({ score }: { score: GastronomeScore }) {
  const { breakdown, reviewCount, socialBoost } = score
  return (
    <section aria-labelledby="score-heading">
      <div className="flex flex-wrap items-end gap-x-5 gap-y-3">
        <p
          className="display text-[112px] sm:text-[152px]"
        >
          <span className="sr-only">Gastronome Score </span>
          {score.score.toFixed(1)}
        </p>
        <h2 id="score-heading" className="text-3xl sm:text-4xl max-w-[9em]">
          {verdict(score)}
        </h2>
      </div>

      <ul className="mt-8 grid gap-5">
        {breakdown.map((c) => (
          <li key={c.source}>
            <div className="flex justify-between font-bold">
              <span>{c.source}</span>
              <span>{c.normalized.toFixed(1)}</span>
            </div>
            <div
              className="mt-1.5 h-3.5"
              style={{ backgroundColor: 'var(--color-surface-muted)' }}
              aria-hidden="true"
            >
              <div
                className="h-full"
                style={{ width: `${c.normalized * 10}%`, backgroundColor: 'var(--color-ink)' }}
              />
            </div>
            <p className="mt-1 text-sm" style={{ color: 'var(--color-text-secondary)' }}>
              {c.native.toFixed(1)} out of {c.nativeMax}
              {breakdown.length > 1 && `, ${Math.round(c.share * 100)}% of the score`}
            </p>
          </li>
        ))}
        {socialBoost > 0 && (
          <li className="flex justify-between font-bold">
            <span>TikTok and Instagram</span>
            <span>+{socialBoost.toFixed(1)}</span>
          </li>
        )}
      </ul>

      <p className="mt-6 max-w-prose">
        We move each rating to one scale of ten, trusting it more when it has more reviews
        {reviewCount ? ` (${reviewCount.toLocaleString()} here)` : ''}.
        {breakdown.length > 1 && ' When sources disagree, the lower one counts for more.'}
        {socialBoost > 0 &&
          ' Attention on TikTok and Instagram adds up to 0.6, and only when the ratings are already good.'}{' '}
        Awards are listed on their own and never change the number.
      </p>
    </section>
  )
}
