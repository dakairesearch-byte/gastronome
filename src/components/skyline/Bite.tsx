/**
 * The bite: scalloped teeth marks showing the crust inside a tower. Sits
 * against one edge of a positioned, clipped tower, over whatever is behind it.
 */
export default function Bite({
  side,
  width,
  top,
}: {
  side: 'left' | 'right'
  /** How far it reaches into the tower, in px. */
  width: number
  top: number | string
}) {
  return (
    <svg
      viewBox="0 0 90 150"
      width={width}
      height={(width * 150) / 90}
      aria-hidden="true"
      className="absolute"
      style={{ [side]: 0, top, transform: side === 'left' ? 'scaleX(-1)' : undefined }}
    >
      <g fill="var(--color-crust)">
        <circle cx="76" cy="26" r="24" />
        <circle cx="50" cy="54" r="26" />
        <circle cx="50" cy="96" r="26" />
        <circle cx="76" cy="124" r="24" />
      </g>
      <g fill="var(--color-crumb)">
        <circle cx="58" cy="12" r="3" />
        <circle cx="30" cy="54" r="3.5" />
        <circle cx="31" cy="100" r="3" />
        <circle cx="62" cy="140" r="3" />
      </g>
      <g fill="var(--color-sky)">
        <circle cx="91" cy="26" r="22" />
        <circle cx="68" cy="56" r="24" />
        <circle cx="68" cy="94" r="24" />
        <circle cx="91" cy="124" r="22" />
        <path d="M70 26H91V124H70Z" />
      </g>
    </svg>
  )
}
