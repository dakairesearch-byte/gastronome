'use client'

import { useState } from 'react'

/** Up to four photos. One that fails to load is dropped, not left as a gap. */
export default function PhotoGrid({ name, photos }: { name: string; photos: string[] }) {
  const [failed, setFailed] = useState<string[]>([])
  const drop = (url: string) => setFailed((f) => (f.includes(url) ? f : [...f, url]))
  const shown = photos.filter((url) => !failed.includes(url)).slice(0, 4)
  if (shown.length === 0) return null
  return (
    <div
      className={`grid gap-2.5 ${shown.length > 1 ? 'grid-cols-2' : ''}`}
      role="group"
      aria-label={`Photos of ${name}`}
    >
      {shown.map((url, i) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={url}
          src={url}
          alt={`${name}, photo ${i + 1}`}
          loading="lazy"
          // It can fail before React has attached onError.
          ref={(img) => {
            if (img?.complete && img.naturalWidth === 0) drop(url)
          }}
          onError={() => drop(url)}
          className={`w-full object-cover ${
            shown.length === 3 && i === 0 ? 'col-span-2 aspect-[2/1]' : 'aspect-[3/2]'
          }`}
        />
      ))}
    </div>
  )
}
