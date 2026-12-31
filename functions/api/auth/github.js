import { parseCookie, verifyTurnstile } from '../../_lib/db.js'

const COOKIE_BASE = 'Path=/; HttpOnly; SameSite=Lax; Secure'

export async function onRequestGet(context, fetchImpl = fetch) {
  const { request, env } = context
  const url = new URL(request.url)
  const code = url.searchParams.get('code')
  const state = url.searchParams.get('state')

  if (!env?.GITHUB_CLIENT_ID || !env?.GITHUB_CLIENT_SECRET || !env?.DB) {
    return new Response('GitHub OAuth or D1 DB is not configured in this environment.', {
      status: 503,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    })
  }

  // Step 1: verify Turnstile CAPTCHA, then redirect user to GitHub OAuth authorize screen
  if (!code) {
    const turnstileToken = url.searchParams.get('turnstile') || ''
    const ok = await verifyTurnstile(
      turnstileToken,
      env?.TURNSTILE_SECRET_KEY,
      request.headers.get('CF-Connecting-IP') || '',
    )
    if (!ok) {
      return new Response('CAPTCHA verification failed', {
        status: 403,
        headers: { 'Content-Type': 'text/plain; charset=utf-8' },
      })
    }
    const nonce = crypto.randomUUID()
    const redirectUri = `${url.origin}/api/auth/github`
    const ghUrl = new URL('https://github.com/login/oauth/authorize')
    ghUrl.searchParams.set('client_id', env.GITHUB_CLIENT_ID)
    ghUrl.searchParams.set('redirect_uri', redirectUri)
    ghUrl.searchParams.set('scope', 'read:user')
    ghUrl.searchParams.set('state', nonce)

    return new Response(null, {
      status: 302,
      headers: {
        Location: ghUrl.toString(),
        'Set-Cookie': `wno_oauth_state=${nonce}; Max-Age=600; ${COOKIE_BASE}`,
      },
    })
  }

  // Step 2: verify state cookie and exchange code for access token
  const expectedState = parseCookie(request.headers.get('Cookie'), 'wno_oauth_state')
  if (!expectedState || !state || expectedState !== state) {
    return new Response('Invalid OAuth state', { status: 400 })
  }

  const tokenRes = await fetchImpl('https://github.com/login/oauth/access_token', {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({
      client_id: env.GITHUB_CLIENT_ID,
      client_secret: env.GITHUB_CLIENT_SECRET,
      code,
    }),
  })
  const tokenData = await tokenRes.json()
  if (!tokenData?.access_token) {
    return new Response('GitHub OAuth exchange failed', { status: 401 })
  }

  const userRes = await fetchImpl('https://api.github.com/user', {
    headers: {
      Authorization: `Bearer ${tokenData.access_token}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'whynotopen.com/1.0',
    },
  })
  if (!userRes.ok) {
    return new Response('Failed to load GitHub profile', { status: 502 })
  }
  const ghUser = await userRes.json()
  const githubId = String(ghUser.id)
  const login = String(ghUser.login || '').toLowerCase()
  const displayName = String(ghUser.name || login || 'Developer').slice(0, 64)
  const avatarUrl = String(ghUser.avatar_url || '')
  const now = new Date().toISOString()

  let user = await env.DB.prepare('SELECT id FROM users WHERE github_id = ?').bind(githubId).first()
  let userId = user?.id
  if (!userId) {
    userId = crypto.randomUUID()
    let username = login.replace(/[^a-z0-9_-]/g, '') || `dev-${githubId.slice(-6)}`
    const taken = await env.DB.prepare('SELECT id FROM users WHERE username = ?').bind(username).first()
    if (taken) username = `${username}-${githubId.slice(-4)}`
    await env.DB.prepare(
      `INSERT INTO users (id, github_id, github_login, username, display_name, avatar_url, last_profile_edit, created_at)
       VALUES (?, ?, ?, ?, ?, ?, '', ?)`,
    )
      .bind(userId, githubId, login, username, displayName, avatarUrl, now)
      .run()
  }

  const sessionToken = crypto.randomUUID()
  const expiresAt = new Date(Date.now() + 7 * 86400000).toISOString()
  await env.DB.prepare('INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)')
    .bind(sessionToken, userId, expiresAt)
    .run()

  const headers = new Headers({ Location: `${url.origin}/dashboard` })
  headers.append('Set-Cookie', `wno_session=${sessionToken}; Max-Age=604800; ${COOKIE_BASE}`)
  headers.append('Set-Cookie', `wno_oauth_state=; Max-Age=0; ${COOKIE_BASE}`)
  return new Response(null, { status: 302, headers })
}

