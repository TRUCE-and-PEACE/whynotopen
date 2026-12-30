import { REGISTRY } from '../../_lib/generated-registry.js'
import { claimSlug, getSessionUser, isSlugTaken, validateClaimSlug, verifyTurnstile } from '../../_lib/db.js'

const JSON_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
}

export async function onRequestGet(context) {
  const { params, env } = context
  const slug = String(params?.slug ?? '').toLowerCase().trim()
  if (!validateClaimSlug(slug)) {
    return new Response(JSON.stringify({ slug, available: false, reason: 'invalid_or_reserved' }), {
      status: 200,
      headers: JSON_HEADERS,
    })
  }
  const taken = await isSlugTaken(env?.DB, slug, REGISTRY)
  return new Response(JSON.stringify({ slug, available: !taken }), {
    status: 200,
    headers: JSON_HEADERS,
  })
}

export async function onRequestPost(context) {
  const { request, params, env } = context
  const user = await getSessionUser(env?.DB, request)
  if (!user) {
    return new Response(JSON.stringify({ error: 'Authentication required' }), { status: 401, headers: JSON_HEADERS })
  }
  const slug = String(params?.slug ?? '').toLowerCase().trim()
  let body = {}
  try {
    body = await request.json()
  } catch {
    body = {}
  }
  try {
    const ok = await verifyTurnstile(body.turnstileToken, env?.TURNSTILE_SECRET_KEY, request.headers.get('CF-Connecting-IP') || '')
    if (!ok) {
      return new Response(JSON.stringify({ error: 'CAPTCHA verification failed' }), { status: 403, headers: JSON_HEADERS })
    }
    const pkg = await claimSlug(env.DB, user.id, slug, body.kind || 'app', body.repo || '', REGISTRY)
    return new Response(JSON.stringify({ package: pkg }), { status: 201, headers: JSON_HEADERS })
  } catch (err) {
    const status = err?.status || 500
    return new Response(JSON.stringify({ error: err?.message || 'Failed to claim name' }), {
      status,
      headers: JSON_HEADERS,
    })
  }
}

