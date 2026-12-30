import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { onRequest as handleRoute } from '../functions/[[path]].js'
import { onRequestGet as handleInstaller } from '../functions/api/installers/[pkg].js'
import { onRequestGet as handleDownload } from '../functions/api/download/[pkg].js'
import { onRequestGet as handleNameGet, onRequestPost as handleNamePost } from '../functions/api/names/[slug].js'
import { onRequestPost as handleMePost } from '../functions/api/auth/me.js'
import { onRequestGet as handleUserGet } from '../functions/api/users/[username].js'
import { buildMidnightAnalytics } from '../functions/_lib/db.js'
import { parseToolSpec, validateSlug, validateVersion } from '../functions/_lib/registry.js'
import { resolveAppDownload, resolveRelease, validateDownloadUrl } from '../functions/_lib/github.js'
import { renderBootstrap, renderInstaller } from '../functions/_lib/installer.js'
import { parseBootstrapCapabilities } from '../functions/_lib/ua.js'
import { injectOgTags } from '../functions/_lib/og.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')

// 1. Validate build-time catalog.json (no _example, _webi, or folders with spaces)
const catalog = JSON.parse(fs.readFileSync(path.join(ROOT, 'frontend', 'public', 'catalog.json'), 'utf8'))
assert.ok(Array.isArray(catalog), 'catalog.json must be an array')
assert.equal(
  catalog.some((t) => t.name.startsWith('_') || t.name.includes(' ')),
  false,
  'underscore and invalid folders must be excluded',
)

// 2. Validate dist artifacts
const distIndex = fs.readFileSync(path.join(ROOT, 'dist', 'index.html'), 'utf8')
assert.ok(fs.existsSync(path.join(ROOT, 'dist', 'catalog.json')), 'dist/catalog.json must exist')
assert.match(distIndex, /<title>WNO<\/title>/)

// 3. Validate dual-routing in functions/[[path]].js
{
  const res = await handleRoute({
    request: new Request('https://example.test/', {
      headers: { 'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15' },
    }),
    env: {},
    next: async () => new Response(distIndex, { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } }),
  })
  assert.equal(res.status, 200)
  assert.match(await res.text(), /<title>WNO<\/title>/)
}

{
  const res = await handleRoute({
    request: new Request('https://example.test/', {
      headers: { 'User-Agent': 'curl/8.5.0' },
    }),
    env: {},
    next: async () => new Response('should not reach static', { status: 500 }),
  })
  assert.equal(res.status, 400)
  assert.match(await res.text(), /Usage: curl -sS https:\/\/whynotopen\.com\/<tool> \| sh/)
}

{
  const res = await handleRoute({
    request: new Request('https://example.test/nonexistent', {
      headers: { 'User-Agent': 'curl/8.5.0' },
    }),
    env: {},
    next: async () => new Response('not found', { status: 404 }),
  })
  assert.equal(res.status, 404)
  assert.match(await res.text(), /not found in catalog/)
}

{
  const res = await handleRoute({
    request: new Request('https://example.test/nonexistent', {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT; Windows NT 10.0; en-US) WindowsPowerShell/5.1.19041' },
    }),
    env: {},
    next: async () => new Response('not found', { status: 404 }),
  })
  assert.equal(res.status, 404)
  assert.match(await res.text(), /Write-Error/)
}

{
  // Unknown tool installer endpoint returns 404 script
  const res = await handleInstaller({
    request: new Request('https://example.test/api/installers/nonexistent@stable.sh', {
      headers: { 'User-Agent': 'curl/8.5.0' },
    }),
    params: { pkg: 'nonexistent@stable.sh' },
    env: {},
  })
  assert.equal(res.status, 404)
  assert.match(await res.text(), /unknown tool/)
}

// 4. Validate Stage 1 & Stage 2 template rendering + GitHub release resolution (mocked)
{
  const bootSh = renderBootstrap({ host: 'https://whynotopen.com', slug: 'mytool', version: 'stable', kind: 'sh' })
  assert.match(bootSh, /WEBI_PKG='mytool'/)
  assert.match(bootSh, /WEBI_VER='stable'/)
  assert.match(bootSh, /\/api\/installers\/\$\{WEBI_PKG\}@\$\{WEBI_VER\}\.sh/)

  const bootPs1 = renderBootstrap({ host: 'https://whynotopen.com', slug: 'mytool', version: 'v1.2.3', kind: 'ps1' })
  assert.match(bootPs1, /\$WEBI_PKG = 'mytool'/)
  assert.match(bootPs1, /\$WEBI_VER = 'v1\.2\.3'/)
  assert.match(bootPs1, /Invoke-RestMethod/)
}

{
  const mockGithubFetch = async (url) => {
    if (url.endsWith('/releases/latest')) {
      return new Response(
        JSON.stringify({ tag_name: 'v2.3.9', draft: false, prerelease: false, assets: [] }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )
    }
    return new Response('Not Found', { status: 404 })
  }

  const capsSh = parseBootstrapCapabilities('curl/whynotopen-bootstrap (os=linux; arch=arm64; formats=tar,zip)', 'sh')
  const relSh = await resolveRelease({ github_sources: 'yv3000/bunpm', tag_prefix: 'v' }, 'stable', capsSh, 'sh', {}, mockGithubFetch)
  assert.equal(relSh.tag, 'v2.3.9')
  assert.equal(relSh.version, '2.3.9')
  assert.equal(relSh.pkgUrl, 'https://github.com/yv3000/bunpm/archive/refs/tags/v2.3.9.tar.gz')

  const sampleSh = `pkg_install() {\n  webi_extract\n  rm -rf "$WEBI_OPT_DIR"\n}\npkg_post_install() {\n  webi_path_add\n}\n`
  const fullSh = renderInstaller({
    host: 'https://whynotopen.com',
    slug: 'mytool',
    version: relSh.version,
    tag: relSh.tag,
    pkgUrl: relSh.pkgUrl,
    toolEntry: { installSh: sampleSh, installPs1: '' },
    kind: 'sh',
  })
  assert.match(fullSh, /WEBI_TAG='v2\.3\.9'/)
  assert.match(fullSh, /\.local\/opt\/\$\{WEBI_PKG\}-\$\{WEBI_TAG\}/)
  assert.match(fullSh, /webi_path_add/)

  const capsPs1 = parseBootstrapCapabilities('PowerShell/whynotopen-bootstrap (os=windows; arch=amd64; formats=zip)', 'ps1')
  const relPs1 = await resolveRelease({ github_sources: 'yv3000/bunpm', tag_prefix: 'v' }, 'stable', capsPs1, 'ps1', {}, mockGithubFetch)
  assert.equal(relPs1.pkgUrl, 'https://github.com/yv3000/bunpm/archive/refs/tags/v2.3.9.zip')
}

// 5. Security boundary checks
assert.equal(validateSlug('__proto__'), false, 'prototype pollution slug must be rejected')
assert.equal(validateSlug('constructor'), false, 'prototype property slug must be rejected')
assert.equal(parseToolSpec('../etc/passwd'), null, 'path traversal must be rejected')
assert.equal(validateVersion("v1';id;"), false, 'shell metacharacters in version must be rejected')
assert.equal(validateVersion('$(whoami)'), false, 'command substitution in version must be rejected')

assert.throws(() => validateDownloadUrl('https://evil.example/payload.tar.gz'), /Untrusted download host/)
assert.throws(() => validateDownloadUrl('http://github.com/a/b.tar.gz'), /Untrusted download host/)

await assert.rejects(
  () =>
    resolveRelease(
      { github_sources: 'yv3000/bunpm', tag_prefix: 'v' },
      'stable',
      { os: 'linux', arch: 'amd64', formats: ['tar'] },
      'sh',
      {},
      async () =>
        new Response(
          JSON.stringify({
            tag_name: 'v2.3.9',
            assets: [{ name: 'bunpm-linux-amd64.tar.gz', browser_download_url: 'https://evil.example/bad.tar.gz' }],
          }),
          { status: 200 },
        ),
    ),
  /Untrusted download host/,
)

const xssHtml = injectOgTags(
  '<title>x</title><meta name="description" content="x" /><meta property="og:title" content="x" /><meta property="og:description" content="x" /><meta property="og:url" content="x" />',
  { name: 'mytool', tagline: '"><script>alert(1)</script>' },
  'https://whynotopen.com',
)
assert.equal(xssHtml.includes('<script>alert(1)</script>'), false, 'OG tags must escape HTML')
assert.match(xssHtml, /&quot;&gt;&lt;script&gt;alert\(1\)&lt;\/script&gt;/)

// 6. Validate direct app download API (mocked fetch)
{
  const mockAppFetch = async () =>
    new Response(
      JSON.stringify({
        tag_name: 'v1.0.0',
        assets: [
          { name: 'Particle-Setup-Windows-x64.exe', browser_download_url: 'https://github.com/TRUCE-and-PEACE/particle/releases/download/v1.0.0/Particle-Setup-Windows-x64.exe' },
          { name: 'Particle-macOS-arm64.dmg', browser_download_url: 'https://github.com/TRUCE-and-PEACE/particle/releases/download/v1.0.0/Particle-macOS-arm64.dmg' },
          { name: 'Particle-Linux-x86_64.AppImage', browser_download_url: 'https://github.com/TRUCE-and-PEACE/particle/releases/download/v1.0.0/Particle-Linux-x86_64.AppImage' },
          { name: 'Particle-Android-universal.apk', browser_download_url: 'https://github.com/TRUCE-and-PEACE/particle/releases/download/v1.0.0/Particle-Android-universal.apk' },
          { name: 'Particle-Setup-Windows-x64.exe.sha256', browser_download_url: 'https://github.com/TRUCE-and-PEACE/particle/releases/download/v1.0.0/Particle-Setup-Windows-x64.exe.sha256' },
        ],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    )

  for (const [plat, ext] of [
    ['windows', '.exe'],
    ['macos', '.dmg'],
    ['linux', '.AppImage'],
    ['android', '.apk'],
  ]) {
    const res = await handleDownload(
      {
        request: new Request(`https://example.test/api/download/wno?platform=${plat}`),
        params: { pkg: 'wno' },
        env: {},
      },
      mockAppFetch,
    )
    assert.equal(res.status, 302, `expected 302 for particle on ${plat}`)
    assert.ok(res.headers.get('Location')?.endsWith(ext), `expected ${ext} for ${plat}, got ${res.headers.get('Location')}`)
  }

  const badPlat = await handleDownload(
    { request: new Request('https://example.test/api/download/wno?platform=beos'), params: { pkg: 'wno' }, env: {} },
    mockAppFetch,
  )
  assert.equal(badPlat.status, 400)

  const unknownApp = await handleDownload(
    { request: new Request('https://example.test/api/download/nope?platform=windows'), params: { pkg: 'nope' }, env: {} },
    mockAppFetch,
  )
  assert.equal(unknownApp.status, 404)

  const direct = await resolveAppDownload({ github_sources: 'TRUCE-and-PEACE/particle', tag_prefix: 'v' }, 'stable', 'android', {}, mockAppFetch)
  assert.equal(direct.tag, 'v1.0.0')
  assert.ok(direct.url.endsWith('.apk'))
}

// 7. Validate Auth, Unique Name Claiming, 1/day Profile Edit, Edge-Cached Profile & Midnight Analytics (mock D1)
{
  function createMockD1() {
    const users = new Map()
    const sessions = new Map()
    const packages = new Map()
    const makeStmt = (sql, params = []) => ({
      bind: (...args) => makeStmt(sql, args),
      first: async () => {
        if (sql.includes('FROM sessions s')) {
          const [token, nowIso] = params
          const s = sessions.get(token)
          if (!s || s.expires_at <= nowIso) return null
          return users.get(s.user_id) || null
        }
        if (sql.includes('SELECT slug FROM packages WHERE slug = ?')) return packages.get(params[0]) || null
        if (sql.includes('FROM users WHERE id = ?')) return users.get(params[0]) || null
        if (sql.includes('FROM users WHERE username = ?')) {
          for (const u of users.values()) if (u.username === params[0]) return u
          return null
        }
        return null
      },
      all: async () => {
        if (sql.includes('FROM packages WHERE owner_id = ?')) {
          return { results: [...packages.values()].filter((p) => p.owner_id === params[0]) }
        }
        return { results: [] }
      },
      run: async () => {
        if (sql.startsWith('INSERT INTO packages')) {
          const [slug, owner_id, kind, repo, created_at] = params
          packages.set(slug, { slug, owner_id, kind, repo, created_at })
        } else if (sql.startsWith('UPDATE users SET username = ?')) {
          const [username, display_name, last_profile_edit, id] = params
          const u = users.get(id)
          if (u) users.set(id, { ...u, username, display_name, last_profile_edit })
        }
        return { success: true }
      },
    })
    users.set('u1', { id: 'u1', github_id: '1', github_login: 'alice', username: 'alice', display_name: 'Alice', avatar_url: '', last_profile_edit: '', created_at: '2026-12-01' })
    users.set('u2', { id: 'u2', github_id: '2', github_login: 'bob', username: 'bob', display_name: 'Bob', avatar_url: '', last_profile_edit: '', created_at: '2026-12-01' })
    sessions.set('tok-alice', { user_id: 'u1', expires_at: '2099-01-01T00:00:00Z' })
    sessions.set('tok-bob', { user_id: 'u2', expires_at: '2099-01-01T00:00:00Z' })
    return { prepare: (sql) => makeStmt(sql) }
  }

  const db = createMockD1()

  // Static slug 'bunpm' must report unavailable
  const existingCheck = await handleNameGet({ params: { slug: 'bunpm' }, env: { DB: db } })
  assert.equal((await existingCheck.json()).available, false)

  // Alice claims 'mynewapp' -> 201
  const c1 = await handleNamePost({
    request: new Request('https://example.test/api/names/mynewapp', {
      method: 'POST',
      headers: { Cookie: 'wno_session=tok-alice', 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind: 'app', repo: 'alice/mynewapp' }),
    }),
    params: { slug: 'mynewapp' },
    env: { DB: db },
  })
  assert.equal(c1.status, 201)

  // Bob tries 'mynewapp' -> 409 Already taken
  const c2 = await handleNamePost({
    request: new Request('https://example.test/api/names/mynewapp', {
      method: 'POST',
      headers: { Cookie: 'wno_session=tok-bob', 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind: 'app' }),
    }),
    params: { slug: 'mynewapp' },
    env: { DB: db },
  })
  assert.equal(c2.status, 409)

  // Bob claims 'mynewapp2' -> 201
  const c3 = await handleNamePost({
    request: new Request('https://example.test/api/names/mynewapp2', {
      method: 'POST',
      headers: { Cookie: 'wno_session=tok-bob', 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind: 'app' }),
    }),
    params: { slug: 'mynewapp2' },
    env: { DB: db },
  })
  assert.equal(c3.status, 201)

  // Profile edit: 1st succeeds (200), 2nd same day rejected (429)
  const p1 = await handleMePost({
    request: new Request('https://example.test/api/auth/me', {
      method: 'POST',
      headers: { Cookie: 'wno_session=tok-alice', 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'alice_dev', displayName: 'Alice Dev' }),
    }),
    env: { DB: db },
  })
  assert.equal(p1.status, 200)

  const p2 = await handleMePost({
    request: new Request('https://example.test/api/auth/me', {
      method: 'POST',
      headers: { Cookie: 'wno_session=tok-alice', 'Content-Type': 'application/json' },
      body: JSON.stringify({ displayName: 'Alice Twice' }),
    }),
    env: { DB: db },
  })
  assert.equal(p2.status, 429)

  // Public creator profile returns Edge Cache header
  const prof = await handleUserGet({ params: { username: 'alice_dev' }, env: { DB: db } })
  assert.equal(prof.status, 200)
  assert.equal(prof.headers.get('Cache-Control'), 'public, max-age=300')
  const profData = await prof.json()
  assert.equal(profData.packages.length, 1)
  assert.equal(profData.packages[0].slug, 'mynewapp')

  // Midnight analytics excludes today and buckets weekly/monthly/total/OS accurately
  const snap = buildMidnightAnalytics(
    [
      { slug: 'mynewapp', day: '2026-12-30', platform: 'windows', count: 999 }, // today -> excluded
      { slug: 'mynewapp', day: '2026-12-29', platform: 'windows', count: 10 },
      { slug: 'mynewapp', day: '2026-12-10', platform: 'android', count: 25 },
      { slug: 'mynewapp', day: '2026-10-01', platform: 'linux', count: 50 },
    ],
    '2026-12-30',
  )
  assert.equal(snap.throughDay, '2026-12-29')
  assert.deepEqual(snap.packages.mynewapp, {
    weekly: 10,
    monthly: 35,
    total: 85,
    platforms: { windows: 10, macos: 0, linux: 50, android: 25 },
  })
}

console.log('ALL VERIFICATION CHECKS PASSED')
