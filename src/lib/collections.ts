/**
 * Saved restaurants and named lists.
 *
 * localStorage holds what the UI shows, so the hooks below stay synchronous.
 * Every change is applied there at once and also added to an outbox, which is
 * sent to Supabase one change at a time, in order. The order matters: the
 * database rejects an item whose list does not exist yet.
 *
 * On sign-in and on each page load the outbox is sent first, then the server's
 * copy replaces the local one. That is what makes a removal on one device
 * reach the others. Offline, the local copy stays and the outbox waits.
 *
 * Signing out clears everything, so saves never pass to the next person using
 * the browser.
 *
 * Saves (`favorites`) and named lists (`collections`) are independent: a
 * restaurant can be in either, both or neither. Changes are announced with
 * window events so every mounted component re-reads the same store.
 */

import { useSyncExternalStore } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'

const FAVORITES_KEY = 'gastronome_favorites'
const COLLECTIONS_KEY = 'gastronome_collections'
const OUTBOX_KEY = 'gastronome_outbox'
const FAVORITES_EVENT = 'gastronome:favorites'
const COLLECTIONS_EVENT = 'gastronome:collections'

/** A named list of restaurant ids. */
export interface Collection {
  id: string
  name: string
  restaurantIds: string[]
  createdAt: string
  updatedAt: string
}

// ---------- Pure helpers ----------

function now(): string {
  return new Date().toISOString()
}

/**
 * A full UUID, because lists get their id here and keep it as the `uuid`
 * primary key in `user_collections`. Falls back to a uuid-shaped random
 * string on older browsers lacking `crypto.randomUUID`.
 */
function makeId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  // RFC4122-ish fallback; uniqueness within a user's own list is enough.
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0
    const v = c === 'x' ? r : (r & 0x3) | 0x8
    return v.toString(16)
  })
}

// ---------- Supabase sync ----------

type Change =
  | { kind: 'save' | 'unsave'; restaurantId: string }
  | { kind: 'create' | 'rename'; listId: string; name: string }
  | { kind: 'delete'; listId: string }
  | { kind: 'add' | 'remove'; listId: string; restaurantId: string }

type QueuedChange = Change & { id: string }

let _supabase: SupabaseClient | null = null
let _userId: string | null = null
/** Sends run one after another, however many callers ask. */
let sending: Promise<unknown> = Promise.resolve()
/** Goes up with every local change, so a load can tell if it is out of date. */
let changeCount = 0

function readOutbox(): QueuedChange[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(OUTBOX_KEY) ?? '[]')
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function writeOutbox(changes: QueuedChange[]) {
  try {
    localStorage.setItem(OUTBOX_KEY, JSON.stringify(changes))
  } catch {
    // Private browsing or storage full: the change stays local.
  }
}

function record(change: Change) {
  changeCount++
  writeOutbox([...readOutbox(), { ...change, id: makeId() }])
  void sendOutbox()
}

function request(supabase: SupabaseClient, userId: string, change: Change) {
  switch (change.kind) {
    case 'save':
      return supabase
        .from('user_favorites')
        .upsert(
          { user_id: userId, restaurant_id: change.restaurantId },
          { onConflict: 'user_id,restaurant_id', ignoreDuplicates: true }
        )
    case 'unsave':
      return supabase
        .from('user_favorites')
        .delete()
        .eq('user_id', userId)
        .eq('restaurant_id', change.restaurantId)
    case 'create':
      return supabase
        .from('user_collections')
        .upsert(
          { id: change.listId, user_id: userId, name: change.name },
          { onConflict: 'id', ignoreDuplicates: true }
        )
    case 'rename':
      return supabase
        .from('user_collections')
        .update({ name: change.name, updated_at: now() })
        .eq('id', change.listId)
    case 'delete':
      // The database removes the list's items with it.
      return supabase.from('user_collections').delete().eq('id', change.listId)
    case 'add':
      return supabase
        .from('user_collection_items')
        .upsert(
          { collection_id: change.listId, restaurant_id: change.restaurantId },
          { onConflict: 'collection_id,restaurant_id', ignoreDuplicates: true }
        )
    case 'remove':
      return supabase
        .from('user_collection_items')
        .delete()
        .eq('collection_id', change.listId)
        .eq('restaurant_id', change.restaurantId)
  }
}

/** Send every queued change. Resolves to true once none are left. */
function sendOutbox(): Promise<boolean> {
  const run = sending.then(async () => {
    while (_supabase && _userId) {
      const [change] = readOutbox()
      if (!change) return true
      const { error, status } = await request(_supabase, _userId, change)
      // No connection, an expired session, or a busy server: try again later.
      if (error && (!status || status === 401 || status === 429 || status >= 500)) return false
      // Anything else is a refusal (the restaurant or list is gone), and
      // retrying would hold up every change behind it.
      if (error) console.warn('[lists] change refused:', change.kind, error)
      writeOutbox(readOutbox().filter((c) => c.id !== change.id))
    }
    return false
  })
  sending = run.catch(() => {})
  return run.catch(() => false)
}

/** Queue whatever was saved before the outbox existed. Runs once per browser. */
function queueOlderSaves() {
  if (localStorage.getItem(OUTBOX_KEY) !== null) return
  // Oldest first, so the server's timestamps keep the newest on top.
  const saves: Change[] = readFavorites()
    .reverse()
    .map((restaurantId) => ({ kind: 'save', restaurantId }))
  const lists = readCollections()
    .reverse()
    .flatMap((c): Change[] => [
      { kind: 'create', listId: c.id, name: c.name },
      ...[...c.restaurantIds]
        .reverse()
        .map((restaurantId): Change => ({ kind: 'add', listId: c.id, restaurantId })),
    ])
  writeOutbox([...saves, ...lists].map((c) => ({ ...c, id: makeId() })))
}

/** Send local changes, then replace the local copy with the server's. */
export async function initCollectionsSync(
  supabase: SupabaseClient,
  userId: string
): Promise<void> {
  _supabase = supabase
  _userId = userId
  try {
    queueOlderSaves()
    // Repeats only if something changed while the server was answering.
    while (await sendOutbox()) {
      const countBefore = changeCount
      const [saves, lists, items] = await Promise.all([
        supabase
          .from('user_favorites')
          .select('restaurant_id')
          .order('created_at', { ascending: false }),
        supabase
          .from('user_collections')
          .select('id, name, created_at, updated_at')
          .order('created_at', { ascending: false }),
        supabase
          .from('user_collection_items')
          .select('collection_id, restaurant_id')
          .order('added_at', { ascending: false }),
      ])
      if (saves.error || lists.error || items.error || _userId !== userId) return
      if (changeCount !== countBefore || readOutbox().length > 0) continue

      const restaurantIds = new Map<string, string[]>()
      for (const { collection_id, restaurant_id } of items.data) {
        restaurantIds.set(collection_id, [...(restaurantIds.get(collection_id) ?? []), restaurant_id])
      }
      writeFavorites(saves.data.map((r) => r.restaurant_id))
      writeCollections(
        lists.data.map((c) => ({
          id: c.id,
          name: c.name,
          restaurantIds: restaurantIds.get(c.id) ?? [],
          createdAt: c.created_at,
          updatedAt: c.updated_at,
        }))
      )
      return
    }
  } catch {
    // Storage or network unavailable: keep showing the local copy.
  }
}

/** Forget the user and their saves on sign-out. */
export function teardownCollectionsSync(): void {
  _supabase = null
  _userId = null
  writeFavorites([])
  writeCollections([])
  writeOutbox([])
}

// ---------- Storage read/write ----------

function readFavorites(): string[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = localStorage.getItem(FAVORITES_KEY)
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}

function writeFavorites(ids: string[]) {
  try {
    localStorage.setItem(FAVORITES_KEY, JSON.stringify(ids.slice(0, 200)))
  } catch {
    // Best effort — private browsing or quota exceeded.
  }
  try {
    window.dispatchEvent(new Event(FAVORITES_EVENT))
  } catch {
    // No-op.
  }
}

function readCollections(): Collection[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = localStorage.getItem(COLLECTIONS_KEY)
    const parsed = raw ? JSON.parse(raw) : []
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter((c): c is Collection =>
        !!c &&
        typeof c === 'object' &&
        typeof c.id === 'string' &&
        typeof c.name === 'string' &&
        Array.isArray(c.restaurantIds)
      )
      .map((c) => ({
        ...c,
        restaurantIds: c.restaurantIds.filter((x): x is string => typeof x === 'string'),
      }))
  } catch {
    return []
  }
}

function writeCollections(collections: Collection[]) {
  try {
    localStorage.setItem(COLLECTIONS_KEY, JSON.stringify(collections))
  } catch {
    // Best effort — private browsing or quota exceeded.
  }
  try {
    window.dispatchEvent(new Event(COLLECTIONS_EVENT))
  } catch {
    // No-op.
  }
}

// ---------- Saves ----------

/** Save or unsave a restaurant, newest first. Returns whether it is now saved. */
export function toggleFavorite(restaurantId: string): boolean {
  const saved = readFavorites()
  const isSaved = saved.includes(restaurantId)
  writeFavorites(isSaved ? saved.filter((id) => id !== restaurantId) : [restaurantId, ...saved])
  record({ kind: isSaved ? 'unsave' : 'save', restaurantId })
  return !isSaved
}

// ---------- Named lists ----------

/** The name as it will be stored. The database allows 1 to 80 characters. */
function listName(name: string): string {
  const trimmed = name.trim().slice(0, 80)
  if (!trimmed) throw new Error('Give the list a name')
  return trimmed
}

/** Create an empty list. Throws if the name is blank. */
export function createCollection(name: string): Collection {
  const list: Collection = {
    id: makeId(),
    name: listName(name),
    restaurantIds: [],
    createdAt: now(),
    updatedAt: now(),
  }
  writeCollections([list, ...readCollections()])
  record({ kind: 'create', listId: list.id, name: list.name })
  return list
}

/** Rename a list. Throws if the name is blank. */
export function renameCollection(id: string, newName: string): void {
  const name = listName(newName)
  writeCollections(
    readCollections().map((c) => (c.id === id ? { ...c, name, updatedAt: now() } : c))
  )
  record({ kind: 'rename', listId: id, name })
}

export function deleteCollection(id: string): void {
  writeCollections(readCollections().filter((c) => c.id !== id))
  record({ kind: 'delete', listId: id })
}

/** Add a restaurant to a list, or take it out. Returns whether it is now in. */
export function toggleInCollection(listId: string, restaurantId: string): boolean {
  const lists = readCollections()
  const list = lists.find((c) => c.id === listId)
  if (!list) return false
  const isIn = list.restaurantIds.includes(restaurantId)
  const restaurantIds = isIn
    ? list.restaurantIds.filter((id) => id !== restaurantId)
    : [restaurantId, ...list.restaurantIds]
  writeCollections(
    lists.map((c) => (c.id === listId ? { ...c, restaurantIds, updatedAt: now() } : c))
  )
  record({ kind: isIn ? 'remove' : 'add', listId, restaurantId })
  return !isIn
}

// ---------- React hooks (useSyncExternalStore) ----------

function subscribe(event: string) {
  return (listener: () => void): (() => void) => {
    window.addEventListener('storage', listener)
    window.addEventListener(event, listener)
    return () => {
      window.removeEventListener('storage', listener)
      window.removeEventListener(event, listener)
    }
  }
}

let cachedFavRaw: string | null = null
let cachedFavValue: string[] = []
function getFavSnapshot(): string[] {
  let raw: string
  try {
    raw = localStorage.getItem(FAVORITES_KEY) ?? '[]'
  } catch {
    raw = '[]'
  }
  if (raw === cachedFavRaw) return cachedFavValue
  cachedFavRaw = raw
  try {
    const parsed = JSON.parse(raw)
    cachedFavValue = Array.isArray(parsed)
      ? parsed.filter((x): x is string => typeof x === 'string')
      : []
  } catch {
    cachedFavValue = []
  }
  return cachedFavValue
}

let cachedColRaw: string | null = null
let cachedColValue: Collection[] = []
function getColSnapshot(): Collection[] {
  let raw: string
  try {
    raw = localStorage.getItem(COLLECTIONS_KEY) ?? '[]'
  } catch {
    raw = '[]'
  }
  if (raw === cachedColRaw) return cachedColValue
  cachedColRaw = raw
  cachedColValue = readCollections()
  return cachedColValue
}

const EMPTY_FAVS: string[] = []
const EMPTY_COLS: Collection[] = []
const serverFavs = (): string[] => EMPTY_FAVS
const serverCols = (): Collection[] => EMPTY_COLS

/** Subscribe to the favorites list. SSR-safe. */
export function useFavorites(): string[] {
  return useSyncExternalStore(subscribe(FAVORITES_EVENT), getFavSnapshot, serverFavs)
}

/** Subscribe to the full list of collections. SSR-safe. */
export function useCollections(): Collection[] {
  return useSyncExternalStore(subscribe(COLLECTIONS_EVENT), getColSnapshot, serverCols)
}
