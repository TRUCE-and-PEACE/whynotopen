import { useEffect, useState } from 'react'
import { REPO, findTool } from './data'
import { Detail, Home, NotFound, States } from './pages'
import { Icon, Link, go } from './ui'

export default function App() {
  const [path, setPath] = useState(location.pathname)
  const [dark, setDark] = useState(() => localStorage.theme !== 'light')

  useEffect(() => {
    const on = () => setPath(location.pathname)
    addEventListener('popstate', on)
    return () => removeEventListener('popstate', on)
  }, [])
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark)
    localStorage.theme = dark ? 'dark' : 'light'
  }, [dark])

  const slug = path.replace(/^\/+|\/+$/g, '')
  const tool = findTool(slug.split('@')[0])
  const page = !slug ? <Home /> : slug === 'states' ? <States /> : tool ? <Detail key={tool.name} tool={tool} /> : <NotFound path={path} />

  useEffect(() => {
    document.title = tool ? `${tool.name} · opengadget.dev` : 'opengadget.dev · one-line installers'
  }, [tool])

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-10 border-b border-line bg-bg/85 backdrop-blur">
        <nav className="mx-auto flex h-14 max-w-6xl items-center gap-2 px-5">
          <Link to="/" className="mr-auto flex items-center gap-2 font-mono text-[15px] font-semibold">
            <span className="grid size-6 place-items-center rounded bg-fg text-xs text-bg">&gt;_</span>
            opengadget<span className="text-faint">.dev</span>
          </Link>
          <button
            type="button"
            onClick={() => {
              if (slug) go('/')
              setTimeout(() => document.querySelector<HTMLInputElement>('#tools input')?.focus(), 50)
            }}
            className="hidden h-9 items-center gap-2 rounded-md border border-line px-3 text-sm text-muted hover:border-line-strong hover:text-fg sm:inline-flex"
          >
            {Icon.search} Search <kbd className="rounded border border-line px-1 font-mono text-xs">/</kbd>
          </button>
          <a href={REPO} className="inline-flex h-9 items-center gap-1.5 rounded-md bg-fg px-3 text-sm font-medium text-bg" aria-label="Add a tool on GitHub">
            {Icon.github} <span className="hidden sm:inline">Add a Tool</span>
          </a>
          <button
            type="button"
            onClick={() => setDark(!dark)}
            aria-label={`Switch to ${dark ? 'light' : 'dark'} mode`}
            className="grid size-9 place-items-center rounded-md border border-line text-muted hover:border-line-strong hover:text-fg"
          >
            {dark ? Icon.sun : Icon.moon}
          </button>
        </nav>
      </header>
      <main className="flex-1">{page}</main>
      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-5 py-8 font-mono text-xs text-muted sm:flex-row sm:items-center sm:justify-between">
          <a href={REPO} className="inline-flex items-center gap-2 hover:text-fg">
            {Icon.github} github.com/yv3000/opengadget.dev
          </a>
          <div className="flex gap-5">
            <Link to="/states" className="hover:text-fg">
              components
            </Link>
            <a href="https://x.com/_yv_3000_" className="hover:text-fg">
              by @_yv_3000_
            </a>
            <span>MIT License</span>
          </div>
        </div>
      </footer>
    </div>
  )
}
