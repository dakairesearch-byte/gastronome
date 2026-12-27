/** Ink with a lighter strip down the right: light comes from the left. */
export function towerFill(shadePx: number): string {
  return `linear-gradient(90deg, var(--color-ink) calc(100% - ${shadePx}px), var(--color-ink-light) calc(100% - ${shadePx}px))`
}

/** Roof shapes in a 100 by 40 box, standing on the tower. */
const ROOFS = [
  'M26 40V34H34V16H66V34H74V40Z M28 17L50 3L72 17Z', // water tank
  'M18 40V16H82V40Z', // setback
  'M0 40V34H100V40Z', // parapet
  'M40 40V20H60V40Z M48.5 22V0H51.5V22Z', // spire
  'M0 40V22L100 6V40Z', // slant
]

export const roofFor = (index: number) => ROOFS[index % ROOFS.length]

/**
 * Heights in px, in proportion to mentions. The tallest fills `max`; nothing
 * drops below `min`, so a dish with few mentions still shows.
 */
export function towerHeights(mentions: number[], max: number, min: number): number[] {
  const tallest = Math.max(...mentions, 1)
  return mentions.map((n) => Math.max(min, Math.round((n / tallest) * max)))
}
