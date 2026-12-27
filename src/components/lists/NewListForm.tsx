'use client'

import { useState } from 'react'
import { FolderPlus } from 'lucide-react'
import { createCollection } from '@/lib/collections'

/** A "New list" button that turns into a name field. */
export default function NewListForm() {
  const [name, setName] = useState<string | null>(null)

  if (name === null) {
    return (
      <button
        type="button"
        onClick={() => setName('')}
        className="inline-flex items-center gap-2 px-4 min-h-[44px] text-sm font-medium transition-colors hover:bg-gray-50"
        style={{
          color: 'var(--color-text)',
          border: '1px solid var(--color-border)',
          borderRadius: 'var(--r-input)',
        }}
      >
        <FolderPlus size={16} aria-hidden="true" /> New list
      </button>
    )
  }

  return (
    <form
      className="flex items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault()
        if (!name.trim()) return
        createCollection(name)
        setName(null)
      }}
    >
      <input
        autoFocus
        value={name}
        maxLength={80}
        placeholder="Date night"
        aria-label="List name"
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') setName(null)
        }}
        className="min-w-0 w-44 px-3 min-h-[44px] text-sm border"
        style={{
          borderColor: 'var(--color-border)',
          borderRadius: 'var(--r-input)',
          backgroundColor: 'var(--color-surface)',
          color: 'var(--color-text)',
        }}
      />
      <button
        type="submit"
        disabled={!name.trim()}
        className="action-cta px-4 min-h-[44px] text-sm font-medium rounded-md disabled:opacity-40"
      >
        Create
      </button>
      <button
        type="button"
        onClick={() => setName(null)}
        className="px-2 min-h-[44px] text-sm"
        style={{ color: 'var(--color-text-secondary)' }}
      >
        Cancel
      </button>
    </form>
  )
}
