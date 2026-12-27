// Insert a vision-extracted menu for one restaurant into restaurant_menu_items.
// Usage: node scripts/insertVisionMenu.ts <path-to-json>
// JSON shape:
//   { restaurant_id: string, items: [{ item_name, price_cents?: number, section?, description? }] }
import { loadEnv, supabaseFor } from './lib/env'
import * as fs from 'fs'

loadEnv()
const supabase = supabaseFor('read') // prefers the service-role key, which --write needs

async function main() {
  const file = process.argv[2]
  if (!file) { console.error('usage: insertVisionMenu.ts <file.json>'); process.exit(1) }
  const payload = JSON.parse(fs.readFileSync(file, 'utf8'))
  const { restaurant_id, items } = payload
  if (!restaurant_id || !Array.isArray(items) || items.length === 0) {
    console.error('bad payload'); process.exit(1)
  }
  // Clear any existing vision-source rows for this restaurant to make this idempotent
  const { error: delErr } = await supabase.from('restaurant_menu_items')
    .delete().eq('restaurant_id', restaurant_id).eq('source', 'website-vision')
  if (delErr) { console.error('delete failed:', delErr.message); process.exit(1) }

  const rows = items
    .filter((x: any) => x && typeof x.item_name === 'string' && x.item_name.trim().length > 1)
    .map((x: any) => ({
      restaurant_id,
      item_name: x.item_name.trim().slice(0, 200),
      section: x.section ? String(x.section).trim().slice(0, 120) : null,
      description: x.description ? String(x.description).trim().slice(0, 500) : null,
      price_cents: (typeof x.price_cents === 'number' && x.price_cents >= 50 && x.price_cents <= 100000) ? x.price_cents : null,
      source: 'website-vision'
    }))
  if (rows.length === 0) { console.error('no valid rows'); process.exit(1) }

  // Dedup within the batch on item_name+section
  const seen = new Set<string>()
  const deduped = rows.filter(r => {
    const k = (r.section || '') + '|' + r.item_name.toLowerCase()
    if (seen.has(k)) return false
    seen.add(k); return true
  })

  const { data: r } = await supabase.from('restaurants').select('name,city').eq('id', restaurant_id).single()
  const { error } = await supabase.from('restaurant_menu_items').insert(deduped)
  if (error) { console.error('insert failed:', error.message); process.exit(1) }
  console.log(`[OK] ${r?.name} (${r?.city}) — ${deduped.length} items inserted`)
}
main().catch(e => { console.error(e); process.exit(1) })
