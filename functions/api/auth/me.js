import { getSessionUser, parseCookie, updateProfileOncePerDay, verifyTurnstile } from '../../_lib/db.js'

const JSON_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
}

export async function onRequestGet(context) {
  const { request, env } = context
  const user = await getSessionUser(env?.DB, request)
  if (!user) {
    return new Response(JSON.stringify({ user: null, packages: [] }), { status: 200, headers: JSON_HEADERS })
  }
  const { results } = await env.DB.prepare(
    'SELECT slug, kind, repo, created_at FROM packages WHERE owner_id = ? ORDER BY created_at DESC',
  )
    .bind(user.id)
    .all()
  return new Response(JSON.stringify({ user, packages: results || [] }), { status: 200, headers: JSON_HEADERS })
}

export async function onRequestPost(context) {
  const { request, env } = context
  const user = await getSessionUser(env?.DB, request)
  if (!user) {
    return new Response(JSON.stringify({ error: 'Authentication required' }), { status: 401, headers: JSON_HEADERS })
  }
  let body
  try {
    body = await request.json()
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON body' }), { status: 400, headers: JSON_HEADERS })
  }
  try {
    const ok = await verifyTurnstile(body.turnstileToken, env?.TURNSTILE_SECRET_KEY, request.headers.get('CF-Connecting-IP') || '')
    if (!ok) {
      return new Response(JSON.stringify({ error: 'CAPTCHA verification failed' }), { status: 403, headers: JSON_HEADERS })
    }
    const updated = await updateProfileOncePerDay(env.DB, user.id, {
      username: body.username,
      displayName: body.displayName,
    })
    return new Response(JSON.stringify({ user: updated }), { status: 200, headers: JSON_HEADERS })
  } catch (err) {
    const status = err?.status || 500
    return new Response(JSON.stringify({ error: err?.message || 'Failed to update profile' }), {
      status,
      headers: JSON_HEADERS,
    })
  }
}

export async function onRequestDelete(context) {
  const { request, env } = context
  const token = parseCookie(request.headers.get('Cookie'), 'wno_session')
  if (token && env?.DB) {
    await env.DB.prepare('DELETE FROM sessions WHERE token = ?').bind(token).run()
  }
  return new Response(JSON.stringify({ ok: true }), {
    status: 200,
    headers: {
      ...JSON_HEADERS,
      'Set-Cookie': 'wno_session=; Max-Age=0; Path=/; HttpOnly; SameSite=Lax; Secure',
    },
  })
}

