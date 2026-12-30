import { useEffect, useRef, useState } from 'react'
import { Icon, Link } from './ui'

const TURNSTILE_SITE_KEY = '0x4AAAAAAHJnE4XnpM8aVIyG'

function TurnstileWidget({ onToken }: { onToken: (t: string) => void }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const w = window as unknown as {
      turnstile?: { render: (el: HTMLElement, opts: Record<string, unknown>) => string; remove: (id: string) => void }
    }
    let widgetId = ''
    const render = () => {
      if (ref.current && w.turnstile && !widgetId) {
        widgetId = w.turnstile.render(ref.current, {
          sitekey: TURNSTILE_SITE_KEY,
          theme: document.documentElement.classList.contains('dark') ? 'dark' : 'light',
          callback: (token: string) => onToken(token),
        })
      }
    }
    if (w.turnstile) {
      render()
    } else {
      const s = document.createElement('script')
      s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
      s.async = true
      s.onload = render
      document.head.appendChild(s)
    }
    return () => {
      if (widgetId && w.turnstile) w.turnstile.remove(widgetId)
    }
  }, [onToken])
  return <div ref={ref} className="min-h-[65px]" />
}

type User = {
  id?: string
  username: string
  display_name: string
  github_login: string
  avatar_url?: string
  last_profile_edit?: string
}

type ClaimedPkg = {
  slug: string
  kind: 'tool' | 'app'
  repo?: string
  created_at: string
}

type AnalyticsSnapshot = {
  generatedAt: string
  throughDay: string
  packages: Record<
    string,
    {
      weekly: number
      monthly: number
      total: number
      platforms: { windows: number; macos: number; linux: number; android: number }
    }
  >
}

export function Dashboard() {
  const [user, setUser] = useState<User | null>(null)
  const [packages, setPackages] = useState<ClaimedPkg[]>([])
  const [loading, setLoading] = useState(true)
  const [sandboxMode, setSandboxMode] = useState(false)

  // Profile form
  const [username, setUsername] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [profileMsg, setProfileMsg] = useState('')

  // Claim name form
  const [slug, setSlug] = useState('')
  const [kind, setKind] = useState<'app' | 'tool'>('app')
  const [repo, setRepo] = useState('')
  const [slugStatus, setSlugStatus] = useState<{ checking: boolean; available?: boolean; text: string }>({
    checking: false,
    text: '',
  })
  const [claimMsg, setClaimMsg] = useState('')
  const [turnstileToken, setTurnstileToken] = useState('')

  // Midnight analytics (static JSON, 0 Function calls)
  const [analytics, setAnalytics] = useState<AnalyticsSnapshot | null>(null)
  const [analyticsOpen, setAnalyticsOpen] = useState(false)

  useEffect(() => {
    fetch('/api/auth/me')
      .then((r) => (r.ok ? r.json() : { user: null, packages: [] }))
      .then((d) => {
        if (d?.user) {
          setUser(d.user)
          setUsername(d.user.username)
          setDisplayName(d.user.display_name)
          setPackages(d.packages || [])
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  const enableSandbox = () => {
    const demoUser: User = {
      username: 'yv_3000',
      display_name: 'Yash Vishwakarma',
      github_login: 'yv3000',
    }
    setSandboxMode(true)
    setUser(demoUser)
    setUsername(demoUser.username)
    setDisplayName(demoUser.display_name)
    setPackages([{ slug: 'particle', kind: 'app', repo: 'TRUCE-and-PEACE/particle', created_at: '2026-12-27' }])
  }

  const checkSlug = async (val: string) => {
    const clean = val.toLowerCase().trim()
    setSlug(val)
    setClaimMsg('')
    if (!clean) {
      setSlugStatus({ checking: false, text: '' })
      return
    }
    if (sandboxMode) {
      const taken = ['particle', 'bunpm', 'butterfly', 'uvpip', 'websentinel', 'wno'].includes(clean)
      setSlugStatus({
        checking: false,
        available: !taken,
        text: taken ? `'${clean}' is already taken` : `'${clean}' is available`,
      })
      return
    }
    setSlugStatus({ checking: true, text: 'Checking...' })
    try {
      const res = await fetch(`/api/names/${encodeURIComponent(clean)}`)
      const data = await res.json()
      setSlugStatus({
        checking: false,
        available: Boolean(data.available),
        text: data.available ? `'${clean}' is available` : `'${clean}' is already taken`,
      })
    } catch {
      setSlugStatus({ checking: false, text: 'Could not check availability' })
    }
  }

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault()
    if (sandboxMode) {
      const today = new Date().toISOString().slice(0, 10)
      if (user?.last_profile_edit === today) {
        setProfileMsg('Profile can only be edited once per day (resets at 00:00 UTC).')
        return
      }
      setUser((u) => (u ? { ...u, username, display_name: displayName, last_profile_edit: today } : u))
      setProfileMsg('Profile updated (1 edit/day limit used for today).')
      return
    }
    const res = await fetch('/api/auth/me', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, displayName, turnstileToken }),
    })
    const data = await res.json()
    if (!res.ok) {
      setProfileMsg(data.error || 'Update failed')
      return
    }
    setUser(data.user)
    setProfileMsg('Profile saved.')
  }

  const claimName = async (e: React.FormEvent) => {
    e.preventDefault()
    const clean = slug.toLowerCase().trim()
    if (!clean) return
    if (sandboxMode) {
      if (!slugStatus.available) {
        setClaimMsg(`'${clean}' is already taken.`)
        return
      }
      setPackages((p) => [{ slug: clean, kind, repo, created_at: new Date().toISOString().slice(0, 10) }, ...p])
      setClaimMsg(`Claimed whynotopen.com/${clean}`)
      setSlug('')
      setRepo('')
      setSlugStatus({ checking: false, text: '' })
      return
    }
    const res = await fetch(`/api/names/${encodeURIComponent(clean)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind, repo, turnstileToken }),
    })
    const data = await res.json()
    if (!res.ok) {
      setClaimMsg(data.error || 'Could not claim name')
      return
    }
    setPackages((p) => [data.package, ...p])
    setClaimMsg(`Claimed whynotopen.com/${clean}`)
    setSlug('')
    setRepo('')
    setSlugStatus({ checking: false, text: '' })
  }

  const loadAnalytics = async () => {
    setAnalyticsOpen(true)
    if (analytics) return
    try {
      const res = await fetch('/analytics.json')
      if (res.ok) setAnalytics(await res.json())
    } catch {
      setAnalytics(null)
    }
  }

  if (loading) {
    return <div className="mx-auto max-w-4xl px-5 py-16 font-mono text-sm text-muted">Loading dashboard...</div>
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-lg px-5 py-24 text-center">
        <p className="font-mono text-xs tracking-wider text-accent uppercase">Creator Dashboard</p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight">Claim unique names &amp; track downloads</h1>
        <p className="mt-2 text-sm text-muted">
          Sign in with GitHub so every tool and app gets a unique <code className="font-mono text-fg">whynotopen.com/&lt;name&gt;</code> URL and daily midnight analytics.
        </p>
        <div className="mt-8 flex flex-col items-center gap-3 sm:flex-row sm:justify-center">
          <a
            href="/api/auth/github"
            className="inline-flex h-10 items-center gap-2 rounded-md bg-fg px-5 text-sm font-medium text-bg"
          >
            {Icon.github} Login with GitHub
          </a>
          <button
            type="button"
            onClick={enableSandbox}
            className="inline-flex h-10 items-center rounded-md border border-line-strong px-4 font-mono text-xs text-muted hover:border-fg hover:text-fg"
          >
            Preview Sandbox Mode
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-5xl px-5 py-10 sm:py-14">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="font-mono text-xs text-accent uppercase">
            Dashboard {sandboxMode ? '· Sandbox Preview' : ''}
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">
            {user.display_name}{' '}
            <Link to={`/@${user.username}`} className="font-mono text-base text-muted hover:text-fg">
              @{user.username}
            </Link>
          </h1>
        </div>
        <button
          type="button"
          onClick={async () => {
            if (!sandboxMode) await fetch('/api/auth/me', { method: 'DELETE' })
            setUser(null)
            setPackages([])
            setSandboxMode(false)
          }}
          className="h-9 rounded-md border border-line-strong px-3 text-sm text-muted hover:border-fg hover:text-fg"
        >
          Sign out
        </button>
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <form onSubmit={saveProfile} className="rounded-xl border border-line bg-panel p-5 space-y-4">
          <div>
            <h2 className="font-semibold">Profile</h2>
            <p className="text-xs text-muted">Editable once per day (resets 00:00 UTC). Public profile is edge-cached for 5 min.</p>
          </div>
          <label className="block space-y-1">
            <span className="text-xs text-muted">Display name</span>
            <input
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="h-9 w-full rounded-md border border-line bg-bg px-3 text-sm outline-none focus:border-fg"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-xs text-muted">Unique username</span>
            <input
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="h-9 w-full rounded-md border border-line bg-bg px-3 font-mono text-sm outline-none focus:border-fg"
            />
          </label>
          <div className="flex items-center justify-between gap-2">
            <button type="submit" className="h-9 rounded-md bg-fg px-4 text-sm font-medium text-bg">
              Save Profile
            </button>
            {profileMsg && <span className="font-mono text-xs text-accent">{profileMsg}</span>}
          </div>
        </form>

        <form onSubmit={claimName} className="rounded-xl border border-line bg-panel p-5 space-y-4">
          <div>
            <h2 className="font-semibold">Claim a unique name</h2>
            <p className="text-xs text-muted">First-come, first-served — just like npm &amp; PyPI.</p>
          </div>
          <label className="block space-y-1">
            <span className="text-xs text-muted">URL slug (whynotopen.com/&lt;slug&gt;)</span>
            <input
              value={slug}
              onChange={(e) => checkSlug(e.target.value)}
              placeholder="e.g. particle"
              className="h-9 w-full rounded-md border border-line bg-bg px-3 font-mono text-sm outline-none focus:border-fg"
            />
            {slugStatus.text && (
              <span className={`block font-mono text-xs ${slugStatus.available ? 'text-accent' : 'text-red-500'}`}>
                {slugStatus.text}
              </span>
            )}
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-xs text-muted">Type</span>
              <select
                value={kind}
                onChange={(e) => setKind(e.target.value as 'app' | 'tool')}
                className="h-9 w-full rounded-md border border-line bg-bg px-2.5 text-sm outline-none focus:border-fg"
              >
                <option value="app">App</option>
                <option value="tool">CLI Tool</option>
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-xs text-muted">GitHub repo (optional)</span>
              <input
                value={repo}
                onChange={(e) => setRepo(e.target.value)}
                placeholder="owner/repo"
                className="h-9 w-full rounded-md border border-line bg-bg px-3 font-mono text-sm outline-none focus:border-fg"
              />
            </label>
          </div>
          <div className="flex items-center justify-between gap-2">
            <button
              type="submit"
              disabled={!slugStatus.available}
              className="h-9 rounded-md bg-accent px-4 font-mono text-sm font-semibold text-accent-fg disabled:opacity-40"
            >
              Claim Name
            </button>
            {claimMsg && <span className="font-mono text-xs text-accent">{claimMsg}</span>}
          </div>
          {!sandboxMode && <TurnstileWidget onToken={setTurnstileToken} />}
        </form>
      </div>

      <section className="mt-6 rounded-xl border border-line bg-panel p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold">Download Analytics</h2>
            <p className="text-xs text-muted">Served from static midnight snapshot (0 API calls). Updates daily after 12:00 AM UTC.</p>
          </div>
          {!analyticsOpen && (
            <button
              type="button"
              onClick={loadAnalytics}
              className="h-9 rounded-md border border-line-strong px-4 font-mono text-xs font-medium hover:border-fg"
            >
              Show Analytics
            </button>
          )}
        </div>

        {analyticsOpen && (
          <div className="mt-5">
            {packages.length === 0 ? (
              <p className="rounded-lg border border-dashed border-line-strong p-4 text-sm text-muted">
                No analytics yet — updates daily after midnight (12:00 AM UTC).
              </p>
            ) : (
              <div className="space-y-3">
                {analytics?.throughDay && (
                  <p className="font-mono text-xs text-faint">Data through {analytics.throughDay}</p>
                )}
                {packages.map((pkg) => {
                  const stats = analytics?.packages?.[pkg.slug]
                  return (
                    <div key={pkg.slug} className="rounded-lg border border-line bg-bg p-4">
                      <div className="flex items-center justify-between gap-2">
                        <Link to={`/${pkg.slug}`} className="font-mono font-semibold hover:text-accent">
                          whynotopen.com/{pkg.slug}
                        </Link>
                        <span className="font-mono text-xs text-faint">{pkg.kind}</span>
                      </div>
                      {stats ? (
                        <div className="mt-3 grid gap-3 sm:grid-cols-4 font-mono text-xs">
                          <div>
                            <p className="text-faint">Weekly (7d)</p>
                            <p className="mt-0.5 text-lg font-semibold text-fg">{stats.weekly}</p>
                          </div>
                          <div>
                            <p className="text-faint">Monthly (30d)</p>
                            <p className="mt-0.5 text-lg font-semibold text-fg">{stats.monthly}</p>
                          </div>
                          <div>
                            <p className="text-faint">Total</p>
                            <p className="mt-0.5 text-lg font-semibold text-accent">{stats.total}</p>
                          </div>
                          <div>
                            <p className="text-faint">OS Split</p>
                            <p className="mt-1 text-muted">
                              Win {stats.platforms.windows} · Mac {stats.platforms.macos} · Lin {stats.platforms.linux} · And {stats.platforms.android}
                            </p>
                          </div>
                        </div>
                      ) : (
                        <p className="mt-2 text-xs text-muted">No downloads recorded yet — updates daily after midnight.</p>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  )
}

export function CreatorProfile({ username }: { username: string }) {
  const [data, setData] = useState<{ user: User; packages: ClaimedPkg[] } | null>(null)
  const [notFound, setNotFound] = useState(false)

  useEffect(() => {
    setNotFound(false)
    setData(null)
    fetch(`/api/users/${encodeURIComponent(username)}`)
      .then((r) => {
        if (!r.ok) {
          setNotFound(true)
          return null
        }
        return r.json()
      })
      .then((d) => {
        if (d?.user) setData(d)
      })
      .catch(() => setNotFound(true))
  }, [username])

  if (notFound) {
    return (
      <div className="mx-auto max-w-2xl px-5 py-24 text-center">
        <p className="font-mono text-sm text-accent">404</p>
        <h1 className="mt-2 text-2xl font-semibold">@{username} not found</h1>
        <Link to="/" className="mt-6 inline-flex h-9 items-center rounded-md bg-fg px-4 text-sm font-medium text-bg">
          Back home
        </Link>
      </div>
    )
  }

  if (!data) {
    return <div className="mx-auto max-w-4xl px-5 py-16 font-mono text-sm text-muted">Loading @{username}...</div>
  }

  return (
    <div className="mx-auto max-w-4xl px-5 py-12">
      <div className="flex items-center gap-4">
        {data.user.avatar_url && (
          <img src={data.user.avatar_url} alt={data.user.username} className="size-14 rounded-full border border-line" />
        )}
        <div>
          <h1 className="text-2xl font-semibold">{data.user.display_name}</h1>
          <p className="font-mono text-sm text-muted">@{data.user.username}</p>
        </div>
      </div>
      <div className="mt-8 grid gap-3 sm:grid-cols-2">
        {data.packages.length ? (
          data.packages.map((p) => (
            <Link key={p.slug} to={`/${p.slug}`} className="rounded-xl border border-line bg-panel p-4 hover:border-fg">
              <div className="flex items-center justify-between">
                <span className="font-mono font-semibold">{p.slug}</span>
                <span className="font-mono text-xs text-faint">{p.kind}</span>
              </div>
              {p.repo && <p className="mt-1 font-mono text-xs text-muted">{p.repo}</p>}
            </Link>
          ))
        ) : (
          <p className="text-sm text-muted">No tools or apps published yet.</p>
        )}
      </div>
    </div>
  )
}

