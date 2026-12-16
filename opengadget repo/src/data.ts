export type Os = 'macos' | 'linux' | 'windows'
export type Block = { h?: string; p?: string; code?: string }
export type Tool = {
  name: string
  tagline: string
  version: string
  tags: string[]
  homepage: string
  npm?: string
  brew?: string
  cheat?: Block[]
}

export const SITE = 'https://opengadget.dev'
export const REPO = 'https://github.com/yv3000/opengadget.dev'
export const CATEGORIES = ['All', 'CLI', 'Node', 'DevTools', 'Utilities']

export const TOOLS: Tool[] = [
  {
    name: 'bunpm',
    tagline: 'Bun-powered package manager that is drop-in for npm.',
    version: 'v2.3.8',
    tags: ['Node', 'CLI'],
    homepage: 'https://github.com/yv3000/bunpm',
    npm: 'bunpm',
    brew: 'bunpm',
    cheat: [
      { p: 'bunpm reads your existing package.json and lockfile. Nothing to migrate.' },
      { h: 'Install dependencies', code: 'bunpm install' },
      { h: 'Add and remove packages', code: 'bunpm add zod\nbunpm add -D vitest\nbunpm remove left-pad' },
      { h: 'Run scripts', p: 'Any script in package.json, with no `run` needed.', code: 'bunpm dev\nbunpm test -- --watch' },
      { h: 'Upgrade bunpm itself', code: 'curl -sS https://opengadget.dev/bunpm | sh' },
    ],
  },
  { name: 'node', tagline: 'JavaScript runtime, installed per-user via official builds.', version: 'v22.11.0', tags: ['Node'], homepage: 'https://nodejs.org', brew: 'node' },
  { name: 'ripgrep', tagline: 'Recursively search directories for a regex, fast.', version: 'v14.1.1', tags: ['CLI', 'Utilities'], homepage: 'https://github.com/BurntSushi/ripgrep', brew: 'ripgrep' },
  { name: 'jq', tagline: 'Slice, filter and transform JSON from the command line.', version: 'v1.7.1', tags: ['CLI', 'Utilities'], homepage: 'https://jqlang.github.io/jq', brew: 'jq' },
  { name: 'gh', tagline: 'GitHub on the command line: PRs, issues, releases.', version: 'v2.62.0', tags: ['DevTools', 'CLI'], homepage: 'https://cli.github.com', brew: 'gh' },
  { name: 'fzf', tagline: 'General-purpose fuzzy finder for any list.', version: 'v0.56.3', tags: ['CLI', 'Utilities'], homepage: 'https://github.com/junegunn/fzf', brew: 'fzf' },
  { name: 'lazygit', tagline: 'Terminal UI for git that makes staging painless.', version: 'v0.44.1', tags: ['DevTools'], homepage: 'https://github.com/jesseduffield/lazygit', brew: 'lazygit' },
  { name: 'deno', tagline: 'Secure TypeScript runtime with batteries included.', version: 'v2.1.2', tags: ['Node', 'DevTools'], homepage: 'https://deno.com', npm: 'deno', brew: 'deno' },
  { name: 'bat', tagline: 'cat with syntax highlighting and git integration.', version: 'v0.24.0', tags: ['CLI', 'Utilities'], homepage: 'https://github.com/sharkdp/bat', brew: 'bat' },
  { name: 'zoxide', tagline: 'A smarter cd that learns your most-used directories.', version: 'v0.9.6', tags: ['CLI', 'Utilities'], homepage: 'https://github.com/ajeetdsouza/zoxide', brew: 'zoxide' },
  { name: 'pnpm', tagline: 'Fast, disk-efficient package manager for Node.', version: 'v9.14.2', tags: ['Node', 'DevTools'], homepage: 'https://pnpm.io', npm: 'pnpm', brew: 'pnpm' },
  { name: 'rea', tagline: 'Reverse engineer anything: one MCP for binaries and apps.', version: 'v1.0.0', tags: ['DevTools'], homepage: 'https://github.com/morluto/rea', npm: 'rea-agents' },
]

export const findTool = (name: string) => TOOLS.find((t) => t.name === name)

export const installCmd = (tool: string, os: Os, version = '') => {
  const t = version && version !== 'stable' ? `${tool}@${version}` : tool
  return os === 'windows' ? `irm ${SITE}/${t} | iex` : `curl -sS ${SITE}/${t} | sh`
}
