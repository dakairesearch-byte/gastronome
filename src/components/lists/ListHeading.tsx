'use client'

import { useRef, useState } from 'react'
import { Pencil, Trash2 } from 'lucide-react'
import { deleteCollection, renameCollection, type Collection } from '@/lib/collections'

const ICON_BUTTON =
  'inline-flex items-center justify-center w-11 h-11 rounded-full transition-colors hover:bg-gray-100'
const SMALL_BUTTON = 'px-3 min-h-[36px] text-sm font-medium rounded-md'

/** A named list's title and size, with rename and delete. */
export default function ListHeading({ list }: { list: Collection }) {
  const [mode, setMode] = useState<'view' | 'rename' | 'delete'>('view')
  const [draft, setDraft] = useState(list.name)
  // Escape removes the input, which can also fire its blur handler.
  const cancelled = useRef(false)

  const count = list.restaurantIds.length

  if (mode === 'rename') {
    return (
      <input
        autoFocus
        value={draft}
        maxLength={80}
        aria-label={`New name for ${list.name}`}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => {
          if (!cancelled.current && draft.trim() && draft.trim() !== list.name) {
            renameCollection(list.id, draft)
          }
          setMode('view')
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur()
          if (e.key === 'Escape') {
            cancelled.current = true
            setMode('view')
          }
        }}
        className="mb-4 w-full max-w-sm px-3 py-2 text-lg border"
        style={{
          borderColor: 'var(--color-border)',
          borderRadius: 'var(--r-input)',
          backgroundColor: 'var(--color-surface)',
          color: 'var(--color-text)',
          fontFamily: 'var(--font-heading)',
        }}
      />
    )
  }

  return (
    <div className="flex flex-wrap items-center gap-x-2 mb-3 min-h-[44px]">
      <h2
        className="text-lg font-semibold break-words min-w-0"
        style={{ color: 'var(--color-text)', fontFamily: 'var(--font-heading)' }}
      >
        {list.name}
      </h2>
      <span className="text-sm" style={{ color: 'var(--color-text-secondary)' }}>
        {count} {count === 1 ? 'restaurant' : 'restaurants'}
      </span>

      {mode === 'view' ? (
        <div className="flex" style={{ color: 'var(--color-text-secondary)' }}>
          <button
            type="button"
            className={ICON_BUTTON}
            aria-label={`Rename ${list.name}`}
            onClick={() => {
              cancelled.current = false
              setDraft(list.name)
              setMode('rename')
            }}
          >
            <Pencil size={15} aria-hidden="true" />
          </button>
          <button
            type="button"
            className={ICON_BUTTON}
            aria-label={`Delete ${list.name}`}
            onClick={() => setMode('delete')}
          >
            <Trash2 size={15} aria-hidden="true" />
          </button>
        </div>
      ) : (
        <div className="flex items-center gap-2 ml-2">
          <span className="text-sm" style={{ color: 'var(--color-text-secondary)' }}>
            Delete this list?
          </span>
          <button
            type="button"
            autoFocus
            className={SMALL_BUTTON}
            style={{ backgroundColor: '#9c2a2a', color: '#fff' }}
            onClick={() => deleteCollection(list.id)}
          >
            Delete
          </button>
          <button
            type="button"
            className={SMALL_BUTTON}
            style={{ border: '1px solid var(--color-border)', color: 'var(--color-text)' }}
            onClick={() => setMode('view')}
          >
            Keep
          </button>
        </div>
      )}
    </div>
  )
}
