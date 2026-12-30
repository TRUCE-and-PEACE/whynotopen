import { getTool, parseToolSpec } from '../../_lib/registry.js'
import { resolveAppDownload } from '../../_lib/github.js'
import { recordDownload } from '../../_lib/db.js'

const VALID_PLATFORMS = new Set(['windows', 'macos', 'linux', 'android'])

export async function onRequestGet(context, fetchImpl = fetch) {
  const { request, params, env } = context
  const rawPkg = Array.isArray(params?.pkg) ? params.pkg.join('/') : String(params?.pkg ?? '')
  const url = new URL(request.url)
  const platform = (url.searchParams.get('platform') || '').toLowerCase()

  if (!VALID_PLATFORMS.has(platform)) {
    return new Response(`Invalid platform '${platform}'. Use: windows, macos, linux, android`, {
      status: 400,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    })
  }

  const parsed = parseToolSpec(rawPkg)
  if (!parsed) {
    return new Response(`App '${rawPkg}' not found`, {
      status: 404,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    })
  }

  const entry = getTool(parsed.slug)
  const conf = entry?.platformReleases?.[platform] || (entry?.meta?.kind !== 'app' ? entry?.releasesConf : null)
  if (!entry || !conf) {
    return new Response(`'${parsed.slug}' does not have a ${platform} build`, {
      status: 404,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    })
  }

  try {
    const resolved = await resolveAppDownload(conf, parsed.version, platform, env, fetchImpl)
    if (env?.DB) {
      const task = recordDownload(env.DB, parsed.slug, platform).catch(() => {})
      if (typeof context.waitUntil === 'function') context.waitUntil(task)
      else await task
    }
    return new Response(null, {
      status: 302,
      headers: {
        Location: resolved.url,
        'Cache-Control': 'public, max-age=300',
      },
    })
  } catch (err) {
    const status = err?.status === 400 || err?.status === 404 ? err.status : 502
    return new Response(err?.message || 'failed to resolve app download', {
      status,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    })
  }
}

