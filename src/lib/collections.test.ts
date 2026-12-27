import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'

/**
 * Lists are kept in the browser and mirrored to Supabase. These tests run the
 * real module against a small stand-in for the server that applies the same
 * rules as the database: an item needs an existing list that the user owns.
 */

const USER = 'user-1'
type Row = Record<string, string>

class FakeServer {
  tables: Record<string, Row[]> = {
    user_favorites: [],
    user_collections: [],
    user_collection_items: [],
  }
  offline = false
  /** Milliseconds each request takes, by table. */
  delay: Record<string, number> = {}
  private clock = 0

  client(): SupabaseClient {
    return { from: (table: string) => this.query(table) } as unknown as SupabaseClient
  }

  private query(table: string) {
    let action = 'select'
    let body: Row = {}
    const filters: [string, string][] = []
    const run = () => {
      const rows = this.tables[table]
      const matches = (r: Row) => filters.every(([c, v]) => r[c] === v)
      if (this.offline) return { data: null, error: { message: 'Failed to fetch' }, status: 0 }
      if (action === 'select') {
        const newestFirst = [...rows].sort((a, b) => Number(b.at) - Number(a.at))
        return { data: newestFirst, error: null, status: 200 }
      }
      if (action === 'delete') {
        this.tables[table] = rows.filter((r) => !matches(r))
        if (table === 'user_collections') {
          const kept = new Set(this.tables.user_collections.map((c) => c.id))
          this.tables.user_collection_items = this.tables.user_collection_items.filter((i) =>
            kept.has(i.collection_id)
          )
        }
        return { data: null, error: null, status: 204 }
      }
      if (action === 'update') {
        rows.filter(matches).forEach((r) => Object.assign(r, body))
        return { data: null, error: null, status: 204 }
      }
      if (body.restaurant_id === 'deleted-restaurant') {
        return { data: null, error: { code: '23503', message: 'no such restaurant' }, status: 409 }
      }
      if (
        table === 'user_collection_items' &&
        !this.tables.user_collections.some((c) => c.id === body.collection_id)
      ) {
        return { data: null, error: { code: '42501', message: 'row-level security' }, status: 403 }
      }
      const keys = {
        user_favorites: ['user_id', 'restaurant_id'],
        user_collections: ['id'],
        user_collection_items: ['collection_id', 'restaurant_id'],
      }[table]!
      if (!rows.some((r) => keys.every((k) => r[k] === body[k]))) {
        rows.push({ ...body, at: String(++this.clock) })
      }
      return { data: null, error: null, status: 201 }
    }
    const builder = {
      select: () => builder,
      order: () => builder,
      eq: (column: string, value: string) => (filters.push([column, value]), builder),
      delete: () => ((action = 'delete'), builder),
      update: (b: Row) => ((action = 'update'), (body = b), builder),
      upsert: (b: Row) => ((action = 'upsert'), (body = b), builder),
      insert: (b: Row) => ((action = 'insert'), (body = b), builder),
      then: (resolve: (v: unknown) => void) =>
        setTimeout(() => resolve(run()), this.delay[table] ?? 1),
    }
    return builder
  }

  favorites = () => this.tables.user_favorites.map((r) => r.restaurant_id).sort()
  items = (listId: string) =>
    this.tables.user_collection_items
      .filter((r) => r.collection_id === listId)
      .map((r) => r.restaurant_id)
      .sort()
}

/** One browser: its own storage and its own copy of the module. */
class Device {
  private store = new Map<string, string>()
  lib!: typeof import('./collections')

  static async open(): Promise<Device> {
    const device = new Device()
    await device.reload()
    return device
  }

  async reload() {
    this.use()
    vi.resetModules()
    this.lib = await import('./collections')
  }

  /** Make this the active browser. */
  use() {
    vi.stubGlobal('window', new EventTarget())
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => this.store.get(k) ?? null,
      setItem: (k: string, v: string) => void this.store.set(k, v),
    })
    return this
  }

  read = (key: string) => JSON.parse(this.store.get(`gastronome_${key}`) ?? '[]')
  write = (key: string, value: unknown) =>
    void this.store.set(`gastronome_${key}`, JSON.stringify(value))
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 80))

let server: FakeServer
beforeEach(() => {
  server = new FakeServer()
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('saving', () => {
  it('reaches the server and a second device', async () => {
    const phone = await Device.open()
    await phone.lib.initCollectionsSync(server.client(), USER)
    phone.lib.toggleFavorite('carbone')
    await settle()

    const laptop = await Device.open()
    await laptop.lib.initCollectionsSync(server.client(), USER)
    expect(laptop.read('favorites')).toEqual(['carbone'])
  })

  it('does not bring back a restaurant removed on another device', async () => {
    const phone = await Device.open()
    await phone.lib.initCollectionsSync(server.client(), USER)
    phone.lib.toggleFavorite('carbone')
    await settle()
    const laptop = await Device.open()
    await laptop.lib.initCollectionsSync(server.client(), USER)

    phone.use().lib.toggleFavorite('carbone')
    await settle()
    laptop.use()
    await laptop.lib.initCollectionsSync(server.client(), USER)
    await settle()

    expect(server.favorites()).toEqual([])
    expect(laptop.read('favorites')).toEqual([])
  })

  it('keeps a change made while the lists are still loading', async () => {
    server.tables.user_favorites.push({ user_id: USER, restaurant_id: 'carbone', at: '0' })
    const phone = await Device.open()
    const loading = phone.lib.initCollectionsSync(server.client(), USER)
    phone.lib.toggleFavorite('lilia')
    await loading
    await settle()
    expect(server.favorites()).toEqual(['carbone', 'lilia'])
    expect(phone.read('favorites').sort()).toEqual(['carbone', 'lilia'])
  })

  it('keeps a change that is sent before a slow load finishes', async () => {
    server.delay.user_collections = 40
    const phone = await Device.open()
    const loading = phone.lib.initCollectionsSync(server.client(), USER)
    await new Promise((resolve) => setTimeout(resolve, 10))
    phone.lib.toggleFavorite('lilia')
    await loading
    expect(phone.read('favorites')).toEqual(['lilia'])
  })

  it('sends changes made offline once the connection is back', async () => {
    const phone = await Device.open()
    await phone.lib.initCollectionsSync(server.client(), USER)
    server.offline = true
    phone.lib.toggleFavorite('carbone')
    await settle()
    expect(phone.read('favorites')).toEqual(['carbone'])

    await phone.reload()
    server.offline = false
    await phone.lib.initCollectionsSync(server.client(), USER)
    expect(server.favorites()).toEqual(['carbone'])
    expect(phone.read('favorites')).toEqual(['carbone'])
  })

  it('is not blocked by a change the server will never accept', async () => {
    const phone = await Device.open()
    await phone.lib.initCollectionsSync(server.client(), USER)
    phone.lib.toggleFavorite('deleted-restaurant')
    phone.lib.toggleFavorite('carbone')
    await settle()
    expect(server.favorites()).toEqual(['carbone'])
  })
})

describe('named lists', () => {
  it('keeps the first restaurant when creating the list is slow', async () => {
    server.delay.user_collections = 20
    const phone = await Device.open()
    await phone.lib.initCollectionsSync(server.client(), USER)
    const list = phone.lib.createCollection('Date night')
    phone.lib.toggleInCollection(list.id, 'carbone')
    await settle()
    expect(server.items(list.id)).toEqual(['carbone'])
  })

  it('carries renames, removals and deletions to another device', async () => {
    const phone = await Device.open()
    await phone.lib.initCollectionsSync(server.client(), USER)
    const dates = phone.lib.createCollection('Date night')
    const pizza = phone.lib.createCollection('Pizza')
    for (const id of ['carbone', 'lilia']) phone.lib.toggleInCollection(dates.id, id)
    await settle()
    const laptop = await Device.open()
    await laptop.lib.initCollectionsSync(server.client(), USER)
    expect(laptop.read('collections')).toHaveLength(2)

    phone.use().lib.renameCollection(dates.id, 'Anniversary')
    phone.lib.toggleInCollection(dates.id, 'carbone')
    phone.lib.deleteCollection(pizza.id)
    await settle()
    laptop.use()
    await laptop.lib.initCollectionsSync(server.client(), USER)
    await settle()

    expect(laptop.read('collections')).toMatchObject([
      { id: dates.id, name: 'Anniversary', restaurantIds: ['lilia'] },
    ])
    expect(server.tables.user_collections).toHaveLength(1)
  })

  it('shows the newest restaurant first after a reload', async () => {
    const phone = await Device.open()
    await phone.lib.initCollectionsSync(server.client(), USER)
    const list = phone.lib.createCollection('Date night')
    for (const id of ['first', 'second', 'third']) phone.lib.toggleInCollection(list.id, id)
    await settle()
    await phone.lib.initCollectionsSync(server.client(), USER)
    expect(phone.read('collections')[0].restaurantIds).toEqual(['third', 'second', 'first'])
  })
})

describe('changing user', () => {
  it('uploads saves made before this version, once', async () => {
    const phone = await Device.open()
    phone.write('favorites', ['lilia', 'carbone'])
    phone.write('collections', [
      { id: 'list-1', name: 'Pizza', restaurantIds: ['lucali'], createdAt: '', updatedAt: '' },
    ])
    await phone.lib.initCollectionsSync(server.client(), USER)
    expect(server.favorites()).toEqual(['carbone', 'lilia'])
    expect(server.items('list-1')).toEqual(['lucali'])
    expect(phone.read('favorites')).toEqual(['lilia', 'carbone'])
  })

  it('leaves nothing behind on sign-out', async () => {
    const phone = await Device.open()
    await phone.lib.initCollectionsSync(server.client(), USER)
    phone.lib.toggleFavorite('carbone')
    await settle()
    phone.lib.teardownCollectionsSync()
    expect(phone.read('favorites')).toEqual([])
    expect(phone.read('outbox')).toEqual([])
    expect(server.favorites()).toEqual(['carbone'])
  })
})
