const SLUG_RE = /^[a-z0-9][a-z0-9_-]{0,63}$/
const USERNAME_RE = /^[a-z0-9][a-z0-9_-]{1,31}$/
const RESERVED_NAMES = new Set(['dashboard', 'settings', 'api', 'admin', 'login', 'logout', 'auth', 'assets', 'catalog', 'analytics', 'wno'])

export function parseCookie(header, name) {
  if (!header) return null
  for (const part of header.split(';')) {
    const idx = part.indexOf('=')
    if (idx === -1) continue
    const k = part.slice(0, idx).trim()
    if (k === name) return decodeURIComponent(part.slice(idx + 1).trim())
  }
  return null
}

export function todayUtcDay(now = new Date()) {
  return now.toISOString().slice(0, 10)
}

export function validateClaimSlug(slug) {
  return typeof slug === 'string' && SLUG_RE.test(slug) && !RESERVED_NAMES.has(slug)
}

export function validateUsername(username) {
  return typeof username === 'string' && USERNAME_RE.test(username) && !RESERVED_NAMES.has(username)
}

export async function getSessionUser(db, request, nowIso = new Date().toISOString()) {
  if (!db) return null
  const token = parseCookie(request.headers.get('Cookie'), 'wno_session')
  if (!token) return null
  const row = await db
    .prepare(
      `SELECT u.id, u.github_id, u.github_login, u.username, u.display_name, u.avatar_url, u.last_profile_edit, u.created_at
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token = ? AND s.expires_at > ?`,
    )
    .bind(token, nowIso)
    .first()
  return row || null
}

export async function isSlugTaken(db, slug, staticRegistry = {}) {
  const s = String(slug || '').toLowerCase().trim()
  if (!validateClaimSlug(s)) return true
  if (Object.prototype.hasOwnProperty.call(staticRegistry, s)) return true
  if (!db) return false
  const row = await db.prepare('SELECT slug FROM packages WHERE slug = ?').bind(s).first()
  return Boolean(row)
}

export async function claimSlug(db, userId, slug, kind = 'app', repo = '', staticRegistry = {}) {
  const s = String(slug || '').toLowerCase().trim()
  if (!validateClaimSlug(s)) {
    const err = new Error('Invalid or reserved package name (use lowercase letters, numbers, - or _)')
    err.status = 400
    throw err
  }
  if (kind !== 'tool' && kind !== 'app') {
    const err = new Error("kind must be 'tool' or 'app'")
    err.status = 400
    throw err
  }
  if (await isSlugTaken(db, s, staticRegistry)) {
    const err = new Error(`'${s}' is already taken`)
    err.status = 409
    throw err
  }
  const now = new Date().toISOString()
  await db
    .prepare('INSERT INTO packages (slug, owner_id, kind, repo, created_at) VALUES (?, ?, ?, ?, ?)')
    .bind(s, userId, kind, String(repo || '').slice(0, 200), now)
    .run()
  return { slug: s, owner_id: userId, kind, repo: String(repo || '').slice(0, 200), created_at: now }
}

export async function updateProfileOncePerDay(db, userId, { username, displayName }, today = todayUtcDay()) {
  const user = await db
    .prepare('SELECT id, github_id, github_login, username, display_name, avatar_url, last_profile_edit, created_at FROM users WHERE id = ?')
    .bind(userId)
    .first()
  if (!user) {
    const err = new Error('User not found')
    err.status = 404
    throw err
  }
  if (user.last_profile_edit === today) {
    const err = new Error('Profile can only be edited once per day (resets at 00:00 UTC)')
    err.status = 429
    throw err
  }
  const nextUsername = username !== undefined ? String(username).toLowerCase().trim() : user.username
  const nextDisplay = displayName !== undefined ? String(displayName).trim().slice(0, 64) : user.display_name
  if (!validateUsername(nextUsername)) {
    const err = new Error('Invalid or reserved username (2-32 chars, lowercase letters, numbers, - or _)')
    err.status = 400
    throw err
  }
  if (!nextDisplay) {
    const err = new Error('Display name cannot be empty')
    err.status = 400
    throw err
  }
  if (nextUsername !== user.username) {
    const taken = await db.prepare('SELECT id FROM users WHERE username = ?').bind(nextUsername).first()
    if (taken) {
      const err = new Error(`Username '@${nextUsername}' is already taken`)
      err.status = 409
      throw err
    }
  }
  await db
    .prepare('UPDATE users SET username = ?, display_name = ?, last_profile_edit = ? WHERE id = ?')
    .bind(nextUsername, nextDisplay, today, userId)
    .run()
  return { ...user, username: nextUsername, display_name: nextDisplay, last_profile_edit: today }
}

export async function recordDownload(db, slug, platform, day = todayUtcDay()) {
  if (!db || !slug || !platform) return
  await db
    .prepare(
      `INSERT INTO daily_downloads (slug, day, platform, count)
       VALUES (?, ?, ?, 1)
       ON CONFLICT(slug, day, platform) DO UPDATE SET count = count + 1`,
    )
    .bind(slug, day, platform)
    .run()
}

// Pure midnight aggregator: includes strictly days < todayUtc (yesterday and earlier).
export function buildMidnightAnalytics(rows, todayUtc = todayUtcDay()) {
  const todayMs = Date.parse(`${todayUtc}T00:00:00Z`)
  const msPerDay = 86400000
  const packages = {}

  for (const row of rows || []) {
    if (!row || typeof row.day !== 'string' || row.day >= todayUtc) continue
    const dayMs = Date.parse(`${row.day}T00:00:00Z`)
    if (Number.isNaN(dayMs)) continue
    const ageDays = Math.round((todayMs - dayMs) / msPerDay)
    const count = Number(row.count) || 0
    if (!packages[row.slug]) {
      packages[row.slug] = {
        weekly: 0,
        monthly: 0,
        total: 0,
        platforms: { windows: 0, macos: 0, linux: 0, android: 0 },
      }
    }
    const entry = packages[row.slug]
    entry.total += count
    if (ageDays <= 30) entry.monthly += count
    if (ageDays <= 7) entry.weekly += count
    if (row.platform && Object.prototype.hasOwnProperty.call(entry.platforms, row.platform)) {
      entry.platforms[row.platform] += count
    }
  }

  const yesterday = new Date(todayMs - msPerDay).toISOString().slice(0, 10)
  return {
    generatedAt: `${todayUtc}T00:00:00Z`,
    throughDay: yesterday,
    packages,
  }
}

export async function verifyTurnstile(token, secret, ip = '', fetchImpl = fetch) {
  if (!secret) return true
  if (!token) return false
  const body = new URLSearchParams({ secret, response: token })
  if (ip) body.set('remoteip', ip)
  const res = await fetchImpl('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    body,
  })
  if (!res.ok) return false
  const data = await res.json()
  return Boolean(data?.success)
}

