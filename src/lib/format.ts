/**
 * Shared formatters for ratings, counts, and other display values.
 * Centralizes precision/abbreviation rules that were previously inlined
 * across 14+ components.
 */

/**
 * Abbreviate large numbers for display next to social/review counts:
 *   1_500_000 → "1.5M"
 *   12_345 → "12.3K"
 *   999 → "999"
 */
export function formatCount(count: number | null | undefined): string {
  if (count == null || Number.isNaN(count)) return '0'
  // 999_950+ rounds to 1.0M at one-decimal precision — promote it so we never
  // print "1000.0K" for values like 999_999.
  if (count >= 999_950) return `${(count / 1_000_000).toFixed(1)}M`
  if (count >= 1_000) return `${(count / 1_000).toFixed(1)}K`
  return count.toLocaleString()
}
