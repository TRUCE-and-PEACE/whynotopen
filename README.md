<div align="center">

# WNO (whynotopen.com)

### Zero-sudo, one-line terminal installer platform & catalog

[![Website](https://img.shields.io/badge/live-whynotopen.com-b5f23d?style=flat-square&logo=cloudflarepages&logoColor=black)](https://whynotopen.com)
[![Tools Registry](https://img.shields.io/badge/tools-WNO--tools-18181b?style=flat-square&logo=github)](https://github.com/TRUCE-and-PEACE/wno-tools)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg?style=flat-square)](LICENSE)
[![OpenSSF Best Practices](https://www.bestpractices.dev/projects/18988/badge)](https://www.bestpractices.dev/projects/18988)
[![Zero Sudo](https://img.shields.io/badge/sudo-never%20required-2f7d14?style=flat-square)](#)

</div>

<br/>

```text
                      https://whynotopen.com/<tool>
                                    |
                  +-----------------+-----------------+
                  v                                   v
       +---------------------+             +---------------------+
       |   Browser / Social  |             |  curl / wget / irm  |
       +----------+----------+             +----------+----------+
                  v                                   v
       +---------------------+             +---------------------+
       |  Catalog UI + Docs  |             |  Stage 1 Bootstrap  |
       |  & Dynamic OG Card  |             | (OS / Arch / Tools) |
       +---------------------+             +----------+----------+
                                                      v
                                           +---------------------+
                                           |   GitHub Releases   |
                                           |   -> ~/.local/bin   |
                                           +---------------------+
```

---

> [!TIP]
> **One URL. Two Brains.** Open `https://whynotopen.com/<tool>` in a browser for docs, OS/shell tabs, and update history — or pipe it in your terminal to install cleanly into `~/.local/bin` with **zero `sudo`**.

---

## Quick Start

```sh
# macOS / Linux (sh, bash, zsh)
curl -sSL whynotopen.com/<tool> | sh

# Windows PowerShell
irm whynotopen.com/<tool> | iex

# Launch the interactive Terminal UI (standalone binary, no Go/Rust/Node needed)
curl -sSL whynotopen.com/wno | sh   # macOS / Linux
irm whynotopen.com/wno | iex        # Windows PowerShell
wno
```

---

## Key Highlights

- **Zero `sudo` / No Admin Rights:** Installs into `~/.local/opt/<tool>-<tag>/`, links binaries into `~/.local/bin/`, and updates `~/.config/envman/PATH.env` (POSIX) or User `PATH` (Windows).
- **Cross-OS Package Managers First:** Highlights universal commands (`npm`, `pip`, `uv`, `cargo`, `go`) first when available, alongside `curl`, `bash`, `zsh`, `wget`, `PowerShell`, and `brew`.
- **Dual-Routing on Cloudflare Edge:** Single Cloudflare Pages deployment serving static UI (`dist/`) + edge Functions (`functions/`).
- **Git-Driven Registries:** No database. Tools live in [`TRUCE-and-PEACE/wno-tools`](https://github.com/TRUCE-and-PEACE/wno-tools); apps live in [`wno-winapp`](https://github.com/TRUCE-and-PEACE/wno-winapp), [`wno-macapp`](https://github.com/TRUCE-and-PEACE/wno-macapp), [`wno-linuxapp`](https://github.com/TRUCE-and-PEACE/wno-linuxapp), and [`wno-androidapp`](https://github.com/TRUCE-and-PEACE/wno-androidapp). Merging a PR triggers an automatic rebuild in ~30s.
- **Hardened by Default:** Strict slug/version allowlists, GitHub-only HTTPS download host allowlist, safe shell/PowerShell quoting, HTML-escaped OpenGraph tags, and security headers.

---

## Repository Structure

| Path | Purpose |
| :--- | :--- |
| `frontend/` | React + Vite + Tailwind v4 web UI (`https://whynotopen.com`) |
| `functions/` | Cloudflare Pages Functions (`[[path]].js` dual-router + `api/installers/[pkg].js` release resolver) |
| `_templates/` | Shared Stage 1 bootstrap and Stage 2 base installer templates (`.sh` & `.ps1`) |
| `scripts/` | `build-catalog.js` (pulls `wno-tools` + 4 app repos, extracts git history, generates `catalog.json` & OG pages) + `verify.mjs` |
| `tui/` | Standalone Go + Bubble Tea interactive Terminal UI (`wno`) |

---

## Local Development

```sh
npm install
npm run build
npm run typecheck
npm run verify
```

Preview locally with Cloudflare Pages Functions:

```sh
npx wrangler pages dev dist
```

---

## License

MIT © [TRUCE & PEACE](https://github.com/TRUCE-and-PEACE)
