sab# Rebrand & Relaunch Guide (`yvtools`)

This guide documents the temporary rename to **`yvtools`** / **`yvtools-tools`** with the **`[NEW DOMAIN]`** placeholder, and provides the exact checklist to relaunch later once you pick a final brand name and domain.

---

## 1. What Was Changed (Temporary Rename & Takedown)

- **Cloudflare:** Deleted custom domains, the old Cloudflare Pages project, and the old DNS zone. No active deployment is running.
- **GitHub Repositories (`TRUCE-and-PEACE`):**
  - Main platform repo renamed to `TRUCE-and-PEACE/yvtools` (private).
  - Tool registry repo renamed to `TRUCE-and-PEACE/yvtools-tools` (private).
  - Local `origin` git remotes updated in both repos.
- **Codebase Cleanup:**
  - Replaced brand references with `yvtools` / `yvtools-tools` and domain URLs with `[NEW DOMAIN]`.
  - Removed the temporary non-affiliation disclaimer from `frontend/src/App.tsx` and `frontend/src/pages.tsx`.
  - Removed the New Relic browser monitoring snippet from `frontend/index.html`.
- **Local Folders:**
  - `X:\all_Folder\project\yvtools-tools` — renamed.
  - `X:\all_Folder\project\opengadget_Repo` — **still needs to be renamed** (was locked while open in the IDE). Close the IDE and run:
    ```powershell
    Rename-Item -Path "X:\all_Folder\project\opengadget_Repo" -NewName "yvtools"
    ```

---

## 2. Files Containing `yvtools`, `yvtools-tools`, or `[NEW DOMAIN]`

When you choose your final name (`<NEW_NAME>`, `<NEW_TOOLS_REPO>`) and domain (`<NEW_DOMAIN>`), update these files:

### Main Repo (`TRUCE-and-PEACE/yvtools`)
- `package.json` & `package-lock.json` (`"name": "yvtools"`)
- `wrangler.toml` (`name = "yvtools"`)
- `README.md` & `CONTRIBUTING.md`
- `frontend/index.html` (`<title>`, `og:site_name`, `og:title`, `og:url`)
- `frontend/src/App.tsx` (brand header, `document.title`, footer GitHub link)
- `frontend/src/data.ts` (`SITE`, `HOST`, `REPO`, `TOOLS_REPO`)
- `frontend/src/pages.tsx` (install commands: `wget`, `bash`, `zsh`, 404 snippet)
- `functions/[[path]].js` (usage/help text, fallback host)
- `functions/_lib/github.js` (`User-Agent` header)
- `functions/_lib/og.js` (dynamic OG tags & title)
- `_templates/bootstrap.sh`, `_templates/bootstrap.ps1`, `_templates/template.sh`, `_templates/template.ps1`
- `scripts/build-catalog.js` (`DEFAULT_TOOLS_REPO`, `YVTOOLS_TOOLS_DIR` / `YVTOOLS_TOOLS_REPO`, `buildOgPages` base URL)
- `scripts/verify.mjs` (assertions for `<title>`, usage string, and `[NEW DOMAIN]`)
- Generated files (auto-updated by `npm run build`): `frontend/public/catalog.json`, `frontend/src/catalog.generated.json`, `functions/_lib/generated-registry.js`

### Tools Repo (`TRUCE-and-PEACE/yvtools-tools`)
- `README.md` & `CONTRIBUTING.md`
- `.github/workflows/validate-pr.yml`
- `.github/workflows/trigger-deploy.yml`
- `_example/README.md`
- `bunpm/README.md`
- `butterfly/README.md`
- `uvpip/README.md`
- `websentinel/README.md`

---

## 3. How to Relaunch with a Final Name & Domain

### Step A — Replace Placeholders & Install Commands
1. Replace `[NEW DOMAIN]` with `<NEW_DOMAIN>` (e.g. `example.dev`) in both repos.
   - Install commands in `frontend/src/data.ts`, `frontend/src/pages.tsx`, `_templates/*`, and each tool's `README.md` will automatically become:
     - POSIX: `curl -sSL <NEW_DOMAIN>/<tool> | sh`
     - Windows: `irm <NEW_DOMAIN>/<tool> | iex`
2. Replace `yvtools` → `<NEW_NAME>` and `yvtools-tools` → `<NEW_TOOLS_REPO>` across both repos.
3. Verify locally:
   ```powershell
   $env:YVTOOLS_TOOLS_DIR = "X:\all_Folder\project\<NEW_TOOLS_REPO>"
   npm run build; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
   npm run typecheck; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
   npm run verify; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
   ```
4. Commit and push both repos.

### Step B — Update GitHub Repos & Org Settings
1. Rename repos (if changing from `yvtools` / `yvtools-tools`):
   ```powershell
   gh repo rename <NEW_NAME> --repo TRUCE-and-PEACE/yvtools --yes
   gh repo rename <NEW_TOOLS_REPO> --repo TRUCE-and-PEACE/yvtools-tools --yes
   ```
2. Update local git remotes:
   ```powershell
   git -C "X:\all_Folder\project\<NEW_NAME>" remote set-url origin https://github.com/TRUCE-and-PEACE/<NEW_NAME>.git
   git -C "X:\all_Folder\project\<NEW_TOOLS_REPO>" remote set-url origin https://github.com/TRUCE-and-PEACE/<NEW_TOOLS_REPO>.git
   ```
3. Make both repos **Public** when ready to accept community PRs (Cloudflare Pages also clones `<NEW_TOOLS_REPO>` during `npm run build`).
4. In GitHub Org **Settings → General**, set the org URL to `https://<NEW_DOMAIN>`, and optionally verify `<NEW_DOMAIN>` under **Verified and approved domains**.

### Step C — Set Up Cloudflare Pages & Custom Domain
1. Add `<NEW_DOMAIN>` to Cloudflare DNS (or update nameservers at your registrar).
2. In Cloudflare Dashboard → **Workers & Pages → Create → Pages → Connect to Git**:
   - Select `TRUCE-and-PEACE/<NEW_NAME>` (`main` branch).
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
3. Under the new Pages project → **Custom domains**:
   - Add `<NEW_DOMAIN>` and `www.<NEW_DOMAIN>`.

### Step D — Wire Up the Deploy Hook (`CF_DEPLOY_HOOK_URL`)
1. In the new Cloudflare Pages project → **Settings → Builds & deployments → Deploy hooks**:
   - Create a hook for branch `main` (e.g. `tools-registry-update`) and copy the generated webhook URL.
2. In GitHub → `TRUCE-and-PEACE/<NEW_TOOLS_REPO>` → **Settings → Secrets and variables → Actions**:
   - Add/update repository secret **`CF_DEPLOY_HOOK_URL`** with the copied webhook URL.
   - Now every merged PR in `<NEW_TOOLS_REPO>` will automatically trigger a rebuild on Cloudflare Pages.

