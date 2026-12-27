import * as fs from 'node:fs'
import * as path from 'node:path'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'

/** Copy `.env.local` into process.env without overriding what is already set. */
export function loadEnv(): void {
  const file = path.join(process.cwd(), '.env.local')
  if (!fs.existsSync(file)) return
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/)
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^(["'])(.*)\1$/, '$2')
  }
}

export function requireEnv(name: string): string {
  const value = process.env[name]
  if (!value) throw new Error(`${name} is not set (environment or .env.local)`)
  return value
}

/**
 * Supabase client for scripts. Writing needs the service-role key: with the
 * public key, row-level security turns an update into a silent no-op.
 */
export function supabaseFor(mode: 'read' | 'write'): SupabaseClient {
  const key =
    mode === 'write'
      ? requireEnv('SUPABASE_SERVICE_ROLE_KEY')
      : process.env.SUPABASE_SERVICE_ROLE_KEY || requireEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY')
  return createClient(requireEnv('NEXT_PUBLIC_SUPABASE_URL'), key, {
    auth: { persistSession: false },
  })
}
