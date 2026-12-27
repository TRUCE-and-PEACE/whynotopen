import { useMemo, useState } from 'react'
import { APP_REPOS, TOOLS, TOOLS_REPO, getCrossOsMethods, installCmd, type AppPlatform, type CrossOsMethod, type Os, type Tool } from './data'
import { CommandLine, CopyButton, Empty, Icon, Link, Tabs, Tag, ToolCard } from './ui'

const OS2 = [
  { id: 'macos' as Os, label: 'macOS / Linux' },
  { id: 'windows' as Os, label: 'Windows' },
]
const guessOs = (): Os => (navigator.userAgent.includes('Win') ? 'windows' : 'macos')

type KindFilter = 'all' | 'tool' | 'app'
const KIND_TABS: { id: KindFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'tool', label: 'Tools' },
  { id: 'app', label: 'Apps' },
]

export function Home({ q, onResetSearch }: { q: string; onResetSearch: () => void }) {
  const [os, setOs] = useState<Os>(guessOs)
  const [kindFilter, setKindFilter] = useState<KindFilter>('all')

  const list = useMemo(() => {
    const s = q.trim().toLowerCase()
    return TOOLS.filter((t) => {
      const k = t.kind ?? 'tool'
      if (kindFilter !== 'all' && k !== kindFilter) return false
      return !s || t.name.includes(s) || t.tagline.toLowerCase().includes(s)
    })
  }, [q, kindFilter])

  const heroTool = '<tool>'
  const heroHint = 'Replace <tool> with the package name (without brackets)'

  return (
    <>
      <section className="border-b border-line">
        <div className="mx-auto max-w-6xl px-5 pt-16 pb-14 sm:pt-24 sm:pb-20">
          <p className="font-mono text-xs tracking-wider text-accent uppercase">No sudo. No bloat. Just one command.</p>
          <h1 className="mt-4 max-w-3xl text-4xl leading-[1.05] font-semibold tracking-tight text-balance sm:text-6xl">
            Install any dev tool with one line.
          </h1>
          <p className="mt-5 max-w-xl text-lg text-muted">
            Every tool lands in your home folder at <code className="font-mono text-fg">~/.local/bin</code>. No root, no background daemons: to uninstall, just delete the directory.
          </p>
          <div className="mt-10 max-w-2xl rounded-xl border border-line bg-panel p-3">
            <div className="flex items-center justify-between gap-3 px-1 pb-3">
              <Tabs value={os === 'linux' ? 'macos' : os} onChange={setOs} options={OS2} size="sm" />
              <span className="hidden font-mono text-xs text-faint sm:inline">{heroHint}</span>
            </div>
            <CommandLine cmd={installCmd(heroTool, os)} />
          </div>
        </div>
      </section>

      <section id="tools" className="mx-auto max-w-6xl px-5 py-14">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Tabs value={kindFilter} onChange={setKindFilter} options={KIND_TABS} size="sm" />
          <p className="font-mono text-xs text-faint">
            {list.length} of {TOOLS.length} items
          </p>
        </div>
        <div className="mt-4">
          {list.length ? (
            <div className={`grid gap-3 sm:grid-cols-2 ${list.length === 2 || list.length === 4 ? '' : 'lg:grid-cols-3'}`}>
              {list.map((t) => (
                <ToolCard key={t.name} tool={t} os={os} />
              ))}
            </div>
          ) : (
            <Empty query={q} onReset={q ? onResetSearch : undefined} />
          )}
        </div>
      </section>

      <section className="border-t border-line">
        <div className="mx-auto max-w-6xl px-5 py-14">
          <div className="flex flex-col gap-6 rounded-xl border border-line bg-panel p-6 sm:flex-row sm:items-center sm:justify-between">
            <div className="max-w-xl">
              <p className="font-mono text-xs tracking-wider text-accent uppercase">Terminal UI (standalone binary)</p>
              <h2 className="mt-2 text-2xl font-semibold tracking-tight">Browse WNO inside your terminal</h2>
              <p className="mt-1.5 text-sm text-muted">
                Install <code className="font-mono text-fg">wno</code> once, then run it anywhere. Full mouse &amp; keyboard support — no Go, Rust, or Node runtime required.
              </p>
            </div>
            <div className="w-full max-w-md space-y-2">
              <CommandLine cmd={installCmd('wno', os)} compact />
              <div className="flex flex-wrap gap-3 px-1 font-mono text-xs text-muted">
                <a href={APP_REPOS.windows} target="_blank" rel="noopener noreferrer" className="hover:text-fg">wno-winapp</a>
                <a href={APP_REPOS.macos} target="_blank" rel="noopener noreferrer" className="hover:text-fg">wno-macapp</a>
                <a href={APP_REPOS.linux} target="_blank" rel="noopener noreferrer" className="hover:text-fg">wno-linuxapp</a>
                <a href={APP_REPOS.android} target="_blank" rel="noopener noreferrer" className="hover:text-fg">wno-androidapp</a>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="border-t border-line">
        <div className="mx-auto max-w-6xl px-5 py-16">
          <h2 className="text-2xl font-semibold tracking-tight">How it works</h2>
          <ol className="mt-8 grid gap-px overflow-hidden rounded-xl border border-line bg-line sm:grid-cols-3">
            {[
              ['Pick a tool', 'Browse or search the catalog above.'],
              ['Run one command', 'curl on macOS and Linux, irm on Windows.'],
              ['Installed locally in your PATH', 'Added to your PATH. No sudo, ever.'],
            ].map(([t, d], i) => (
              <li key={t} className="bg-panel p-6">
                <span className="font-mono text-sm text-accent">0{i + 1}</span>
                <p className="mt-3 font-semibold">{t}</p>
                <p className="mt-1 text-sm text-muted">{d}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>
    </>
  )
}

const OS3 = [
  { id: 'macos' as Os, label: 'macOS' },
  { id: 'linux' as Os, label: 'Linux' },
  { id: 'windows' as Os, label: 'Windows' },
]

type MethodId = CrossOsMethod | 'shell' | 'bash' | 'zsh' | 'wget' | 'brew'

const PLATFORM_LABEL: Record<AppPlatform, string> = {
  windows: 'Windows',
  macos: 'macOS',
  linux: 'Linux',
  android: 'Android',
}

export function Detail({ tool, initialVersion }: { tool: Tool; initialVersion?: string }) {
  const [os, setOs] = useState<Os>(guessOs)
  const isApp = tool.kind === 'app'
  const appPlatforms = tool.platforms?.length ? tool.platforms : (['windows', 'macos', 'linux', 'android'] as AppPlatform[])
  const [appPlatform, setAppPlatform] = useState<AppPlatform>(() => {
    const g = guessOs()
    return appPlatforms.includes(g) ? g : appPlatforms[0]
  })
  const crossMethods = getCrossOsMethods(tool)
  const [method, setMethod] = useState<MethodId>(() => crossMethods[0]?.id ?? 'shell')
  const [version, setVersion] = useState(initialVersion || 'stable')

  const versionOptions = Array.from(new Set(['stable', tool.version, ...(initialVersion && initialVersion !== 'stable' ? [initialVersion] : []), 'beta']))

  const methods: { id: MethodId; label: string }[] = [
    ...crossMethods.map((c) => ({ id: c.id as MethodId, label: c.label })),
    { id: 'shell', label: os === 'windows' ? 'PowerShell' : 'curl' },
    ...(os !== 'windows'
      ? [
          { id: 'bash' as const, label: 'bash' },
          { id: 'zsh' as const, label: 'zsh' },
          { id: 'wget' as const, label: 'wget' },
        ]
      : []),
    ...(tool.brew && os !== 'windows' ? [{ id: 'brew' as const, label: 'brew' }] : []),
  ]
  const m = methods.some((x) => x.id === method) ? method : methods[0].id
  const v = version === 'stable' ? '' : version
  const spec = v ? `${tool.name}@${v}` : tool.name
  const crossHit = crossMethods.find((c) => c.id === m)
  const cmd = crossHit
    ? crossHit.cmd(v)
    : m === 'brew'
      ? `brew install ${tool.brew}`
      : m === 'wget'
        ? `wget -qO- whynotopen.com/${spec} | sh`
        : m === 'bash'
          ? `curl -sSL whynotopen.com/${spec} | bash`
          : m === 'zsh'
            ? `curl -sSL whynotopen.com/${spec} | zsh`
            : installCmd(tool.name, os, version)
  const updateCmd = crossHit
    ? crossHit.updateCmd()
    : m === 'brew'
      ? `brew upgrade ${tool.brew}`
      : m === 'wget'
        ? `wget -qO- whynotopen.com/${tool.name} | sh`
        : m === 'bash'
          ? `curl -sSL whynotopen.com/${tool.name} | bash`
          : m === 'zsh'
            ? `curl -sSL whynotopen.com/${tool.name} | zsh`
            : installCmd(tool.name, os)
  const win = os === 'windows'
  const verSuffix = version === 'stable' || version === 'beta' ? tool.version : version
  const uninstallCmd = win
    ? `Remove-Item -Recurse $env:USERPROFILE\\.local\\opt\\${tool.name}-${verSuffix}`
    : `rm -rf ~/.local/opt/${tool.name}-${verSuffix}`
  const paths = win
    ? [`%USERPROFILE%\\.local\\bin\\${tool.name}.cmd`, `%USERPROFILE%\\.local\\opt\\${tool.name}-${verSuffix}\\`, '%USERPROFILE%\\.config\\envman\\PATH.env']
    : [`~/.local/bin/${tool.name}`, `~/.local/opt/${tool.name}-${verSuffix}/`, '~/.config/envman/PATH.env']
  const cheat = tool.cheat ?? []

  return (
    <div className="mx-auto max-w-6xl px-5 py-10 sm:py-14">
      <Link to="/" className="font-mono text-sm text-muted hover:text-fg">
        ← all tools
      </Link>
      <header className="mt-6 flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-mono text-3xl font-semibold tracking-tight sm:text-4xl">{tool.name}</h1>
          {tool.tagline && <p className="mt-1.5 text-muted">{tool.tagline}</p>}
          {tool.tags.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {tool.tags.map((t) => (
                <Tag key={t}>{t}</Tag>
              ))}
            </div>
          )}
        </div>
        <div className="flex items-center gap-2">
          <label className="sr-only" htmlFor="ver">
            Version
          </label>
          <select
            id="ver"
            value={version}
            onChange={(e) => setVersion(e.target.value)}
            className="h-9 rounded-md border border-line-strong bg-panel px-2.5 font-mono text-sm outline-none focus:border-fg"
          >
            {versionOptions.map((opt) => (
              <option key={opt} value={opt}>
                @{opt}
              </option>
            ))}
          </select>
          <a href={tool.homepage} className="inline-flex h-9 items-center gap-1.5 rounded-md border border-line-strong px-3 text-sm font-medium hover:border-fg">
            {tool.homepage.includes('github.com') ? Icon.github : null} Homepage {Icon.external}
          </a>
        </div>
      </header>

      {isApp ? (
        <section aria-label="Download" className="mt-10 rounded-xl border border-line bg-panel p-3 sm:p-4">
          <div className="flex flex-wrap items-center justify-between gap-2.5 pb-3">
            <Tabs
              value={appPlatform}
              onChange={setAppPlatform}
              options={appPlatforms.map((p) => ({ id: p, label: PLATFORM_LABEL[p] }))}
              size="sm"
            />
            <a
              href={`/api/download/${spec}?platform=${appPlatform}`}
              download
              className="inline-flex h-9 items-center gap-1.5 rounded-md bg-accent px-4 font-mono text-sm font-semibold text-accent-fg hover:opacity-90"
            >
              Download for {PLATFORM_LABEL[appPlatform]}
            </a>
          </div>
          <CommandLine
            cmd={
              appPlatform === 'windows'
                ? `iwr "https://whynotopen.com/api/download/${spec}?platform=windows" -OutFile "$HOME\\Downloads\\${tool.name}-setup.exe"`
                : `curl -sSL "https://whynotopen.com/api/download/${spec}?platform=${appPlatform}" -LOJ --output-dir ~/Downloads`
            }
          />
          <p className="mt-3 px-1 text-xs text-muted">
            Direct download via WNO without leaving the page.
          </p>
        </section>
      ) : (
        <section aria-label="Install" className="mt-10 rounded-xl border border-line bg-panel p-3 sm:p-4">
          <div className="flex flex-wrap items-center gap-2.5 pb-3">
            <Tabs value={os} onChange={setOs} options={OS3} size="sm" />
            <span aria-hidden="true" className="hidden h-5 w-px bg-line sm:block" />
            <Tabs value={m} onChange={setMethod} options={methods} size="sm" />
          </div>
          <CommandLine cmd={cmd} />
          {(m === 'shell' || m === 'bash' || m === 'zsh' || m === 'wget') && (
            <p className="mt-3 px-1 text-xs text-muted">
              Installs {version === 'stable' ? 'the latest stable release' : `@${version}`} to your home folder. Works in sh, bash, and zsh — no sudo prompt.
            </p>
          )}
        </section>
      )}

      <div className="mt-10 grid gap-10 lg:grid-cols-[1fr_320px]">
        <article>
          {cheat.length > 0 && (
            <>
              <h2 className="text-xl font-semibold tracking-tight">Cheat sheet &amp; usage</h2>
              <div className="mt-5 space-y-6">
                {cheat.map((b, i) => {
                  if (!b.h && !b.p && b.code && cheat[i - 1]?.h?.trim().toLowerCase() === 'update') return null
                  const code = b.h?.trim().toLowerCase() === 'update' ? updateCmd : b.code
                  return (
                    <div key={i}>
                      {b.h && <h3 className="mb-2 font-semibold">{b.h}</h3>}
                      {b.p && <p className="mb-3 text-muted">{b.p}</p>}
                      {code && <CodeBlock code={code} />}
                    </div>
                  )
                })}
              </div>
            </>
          )}
        </article>
        <aside className="h-fit rounded-xl border border-line bg-panel p-5 lg:sticky lg:top-20">
          <h2 className="font-semibold">What gets installed</h2>
          <ul className="mt-4 space-y-3">
            {paths.map((p, i) => (
              <li key={p}>
                <p className="text-xs text-faint">{['Binary', 'Versioned files', 'PATH entry'][i]}</p>
                <code className="mt-0.5 block font-mono text-sm break-all">{p}</code>
              </li>
            ))}
          </ul>
          <div className="mt-5 border-t border-line pt-4">
            <p className="text-xs text-faint">Uninstall</p>
            <p className="mt-1 text-sm text-muted">Delete the paths above, or run:</p>
            <code
              tabIndex={0}
              aria-label="Uninstall command"
              className="no-scrollbar mt-2 block w-full overflow-x-auto rounded-lg border border-line bg-bg px-3 py-2 font-mono text-xs whitespace-nowrap select-all text-fg focus-visible:outline-2 focus-visible:outline-accent"
            >
              {uninstallCmd}
            </code>
          </div>
          {tool.listedAt && (
            <div className="mt-5 border-t border-line pt-4">
              <p className="text-xs text-faint">History</p>
              <dl className="mt-2 space-y-1.5 font-mono text-xs">
                <div className="flex justify-between gap-2">
                  <dt className="text-muted">Listed</dt>
                  <dd className="text-fg">{tool.listedAt}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-muted">Updates</dt>
                  <dd className="text-fg">{tool.updates ?? 0}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-muted">Latest update</dt>
                  <dd className="text-fg">{tool.updatedAt}</dd>
                </div>
              </dl>
            </div>
          )}
        </aside>
      </div>
    </div>
  )
}

function CodeBlock({ code }: { code: string }) {
  return (
    <div className="relative rounded-lg border border-line bg-panel">
      <pre className="overflow-x-auto p-4 pr-24 font-mono text-sm leading-relaxed">
        {code.split('\n').map((l, i) => (
          <div key={i}>
            <span className="text-faint select-none">$ </span>
            {l}
          </div>
        ))}
      </pre>
      <div className="absolute top-2.5 right-2.5">
        <CopyButton text={code} compact />
      </div>
    </div>
  )
}

export function NotFound({ path }: { path: string }) {
  return (
    <div className="mx-auto max-w-2xl px-5 py-24 text-center">
      <p className="font-mono text-sm text-accent">404</p>
      <h1 className="mt-3 text-3xl font-semibold tracking-tight">No tool at {path}</h1>
      <div className="mx-auto mt-6 max-w-md rounded-lg border border-line bg-panel p-4 text-left font-mono text-sm">
        <p className="text-muted">$ curl -sS whynotopen.com{path} | sh</p>
        <p className="mt-1 text-red-500">error: '{path.slice(1)}' not found in catalog</p>
      </div>
      <div className="mt-8 flex justify-center gap-2">
        <Link to="/" className="inline-flex h-10 items-center rounded-md bg-fg px-4 text-sm font-medium text-bg">
          Browse all tools
        </Link>
        <a href={TOOLS_REPO} target="_blank" rel="noopener noreferrer" className="inline-flex h-10 items-center gap-1.5 rounded-md border border-line-strong px-4 text-sm font-medium hover:border-fg">
          {Icon.github} Add it
        </a>
      </div>
    </div>
  )
}

