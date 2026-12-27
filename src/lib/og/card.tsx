import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { ImageResponse } from 'next/og'
import type { DishCount } from '@/lib/dishes'

/**
 * The picture shown when a page is shared: 1200 by 630, sky, title and a
 * skyline. It is drawn outside the browser, so it cannot use Tailwind or CSS
 * variables; the colours repeat globals.css.
 */
export const OG_SIZE = { width: 1200, height: 630 }

const SKY = '#FFBF3F'
const INK = '#1B2138'
const INK_LIGHT = '#323E66'
const CRUST = '#A8460F'

const TOWER = 128
const TALLEST = 430

export async function shareCard({
  title,
  line,
  score,
  dishes,
}: {
  title: string
  line: string
  score?: number
  /** Most mentioned first; up to four are drawn. */
  dishes: DishCount[]
}) {
  // Traced into the deployment by outputFileTracingIncludes in next.config.ts.
  const font = await readFile(path.join(process.cwd(), 'src/lib/og/BigShoulders-Black.ttf'))
  const towers = dishes.slice(0, 4)
  const most = towers[0]?.mentions ?? 1

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          backgroundColor: SKY,
          color: INK,
          fontFamily: 'Big Shoulders',
        }}
      >
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            flex: 1,
            padding: '56px 24px 52px 64px',
          }}
        >
          <div style={{ display: 'flex', fontSize: 40 }}>Gastronome</div>
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            {score != null && (
              <div style={{ display: 'flex', fontSize: 150, lineHeight: 0.85 }}>{score.toFixed(1)}</div>
            )}
            <div
              style={{
                display: 'flex',
                fontSize: title.length > 24 ? 74 : 104,
                lineHeight: 0.95,
                marginTop: 20,
              }}
            >
              {title}
            </div>
            <div style={{ display: 'flex', fontSize: 38, marginTop: 16 }}>{line}</div>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: 12, paddingRight: 56 }}>
          {towers.map((dish, i) => {
            const height = Math.max(24, Math.round((dish.mentions / most) * TALLEST))
            return (
              <div
                key={dish.name}
                style={{ display: 'flex', flexDirection: 'column', width: TOWER }}
              >
                <div style={{ display: 'flex', fontSize: 26, lineHeight: 1, paddingBottom: 10 }}>
                  {dish.name}
                </div>
                <div
                  style={{
                    display: 'flex',
                    position: 'relative',
                    overflow: 'hidden',
                    height,
                    backgroundColor: INK,
                    borderRight: `14px solid ${INK_LIGHT}`,
                  }}
                >
                  {i === 0 &&
                    [CRUST, SKY].map((color, layer) =>
                      [40, 78, 116].map((top, n) => (
                        <div
                          key={`${color}${top}`}
                          style={{
                            position: 'absolute',
                            top: top + layer * 4,
                            left: (n === 1 ? 62 : 82) + layer * 14,
                            width: 62 - layer * 8,
                            height: 62 - layer * 8,
                            borderRadius: 62,
                            backgroundColor: color,
                          }}
                        />
                      ))
                    )}
                </div>
              </div>
            )
          })}
        </div>
      </div>
    ),
    { ...OG_SIZE, fonts: [{ name: 'Big Shoulders', data: font, weight: 900 }] }
  )
}
