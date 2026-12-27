'use client'

import { useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'

const EDGE = 8

/**
 * Places its children just below `anchor`, right edges lined up, in a layer of
 * the page body. Cards clip whatever leaves their rounded corners, so a menu
 * opened from inside one has to live outside it. Kept within the window.
 */
export default function AnchoredLayer({
  anchor,
  layerRef,
  children,
}: {
  anchor: RefObject<HTMLElement | null>
  layerRef?: RefObject<HTMLDivElement | null>
  children: ReactNode
}) {
  const ownRef = useRef<HTMLDivElement | null>(null)
  const ref = layerRef ?? ownRef
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null)

  useLayoutEffect(() => {
    const place = () => {
      if (!anchor.current || !ref.current) return
      const from = anchor.current.getBoundingClientRect()
      const { width, height } = ref.current.getBoundingClientRect()
      const below = from.bottom + EDGE
      const above = from.top - EDGE - height
      const top = below + height > window.innerHeight && above >= EDGE ? above : below
      const furthestLeft = document.documentElement.clientWidth - width - EDGE
      setPosition({
        top: top + window.scrollY,
        left: Math.max(EDGE, Math.min(from.right - width, furthestLeft)) + window.scrollX,
      })
    }
    place()
    window.addEventListener('resize', place)
    return () => window.removeEventListener('resize', place)
  }, [anchor, ref])

  return createPortal(
    <div
      ref={ref}
      className="absolute z-[60]"
      style={position ?? { top: 0, left: 0, opacity: 0 }}
      // A click here still bubbles to the card in React's tree.
      onClick={(e) => e.stopPropagation()}
    >
      {children}
    </div>,
    document.body
  )
}
