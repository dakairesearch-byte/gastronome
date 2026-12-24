/**
 * Public origin for absolute URLs (sitemap, robots, social previews), without
 * a trailing slash.
 *
 * NEXT_PUBLIC_SITE_URL wins when set. Otherwise Vercel supplies the project's
 * production domain, so a missing setting no longer publishes a sitemap full
 * of localhost links.
 */
function resolveSiteUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL
  if (explicit) return explicit.replace(/\/+$/, '')
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL ?? process.env.VERCEL_URL
  return host ? `https://${host}` : 'http://localhost:3000'
}

export const SITE_URL = resolveSiteUrl()
