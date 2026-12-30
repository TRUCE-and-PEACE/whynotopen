import { validateUsername } from '../../_lib/db.js'

// Edge-cached for 5 minutes: 10,000 profile visitors = ~1 Function invocation.
const CACHED_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'public, max-age=300',
}

export async function onRequestGet(context) {
  const { params, env } = context
  const username = String(params?.username ?? '').toLowerCase().trim()
  if (!validateUsername(username) || !env?.DB) {
    return new Response(JSON.stringify({ error: 'User not found' }), {
      status: 404,
      headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
    })
  }

  const user = await env.DB.prepare(
    'SELECT id, username, display_name, avatar_url, github_login, created_at FROM users WHERE username = ?',
  )
    .bind(username)
    .first()

  if (!user) {
    return new Response(JSON.stringify({ error: 'User not found' }), {
      status: 404,
      headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
    })
  }

  const { results } = await env.DB.prepare(
    'SELECT slug, kind, repo, created_at FROM packages WHERE owner_id = ? ORDER BY created_at DESC',
  )
    .bind(user.id)
    .all()

  const publicUser = {
    username: user.username,
    display_name: user.display_name,
    avatar_url: user.avatar_url,
    github_login: user.github_login,
    created_at: user.created_at,
  }

  return new Response(JSON.stringify({ user: publicUser, packages: results || [] }), {
    status: 200,
    headers: CACHED_HEADERS,
  })
}

