import Image from 'next/image'

const FILES = {
  1: '/logos/michelin-1-star.svg',
  2: '/logos/michelin-2-stars.svg',
  3: '/logos/michelin-3-stars.svg',
}

/** The Michelin Guide's own star, from Wikimedia Commons, to name the guide. */
export function MichelinStarIcon({
  size = 14,
  title,
  count = 1,
}: {
  size?: number
  title?: string
  count?: 1 | 2 | 3
}) {
  return (
    <Image
      src={FILES[count]}
      alt={title ?? ''}
      width={size * count}
      height={size}
      style={{ objectFit: 'contain', display: 'inline-block' }}
      unoptimized
    />
  )
}
