'use client'

import { useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'
import { initCollectionsSync, teardownCollectionsSync } from '@/lib/collections'

/**
 * Mount-once bridge that keeps the localStorage bookmark/collection
 * cache in sync with the signed-in user's server-side rows. Renders
 * nothing. Mounted in the root layout so a single auth listener drives
 * sync for the whole app (individual BookmarkButtons no longer need to
 * each manage server sync).
 *
 * On sign-in, and again when the connection returns: sends any waiting
 * changes, then loads the server's copy. On sign-out: clears the local cache
 * so saves don't leak across users on a shared device.
 */
export default function CollectionsSync() {
  useEffect(() => {
    const supabase = createClient()
    let active = true

    const syncIfSignedIn = async () => {
      const { data } = await supabase.auth.getSession()
      const user = data.session?.user
      if (active && user) void initCollectionsSync(supabase, user.id)
    }
    window.addEventListener('online', syncIfSignedIn)

    // Fires once on load with the current session, then on every change.
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return
      if (session?.user) void initCollectionsSync(supabase, session.user.id)
      else teardownCollectionsSync()
    })

    return () => {
      active = false
      window.removeEventListener('online', syncIfSignedIn)
      try {
        listener?.subscription?.unsubscribe?.()
      } catch {
        /* unmount path */
      }
    }
  }, [])

  return null
}
