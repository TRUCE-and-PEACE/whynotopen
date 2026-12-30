# Future Roadmap & Context (`whynotopen.com`)

Notes for upcoming features so we can pick them up with full context later.

---

## 1. Custom Download Path (Terminal One-Liners & `wno` CLI)

### User's Idea & Goal
- Allow users to download apps (e.g. `particle`) from the terminal to either:
  - **Default location** (`~/Downloads`) when no path is given.
  - **Custom absolute or relative path** when specified, ideally with a short syntax:
    - Windows example: `irm whynotopen.com/particle | iex ~X:\all_Folder\test` or relative `irm whynotopen.com/particle | iex ~test`
    - macOS/Linux example: `curl -sSL whynotopen.com/particle | sh ~X:\all_Folder\test` (or relative)
    - `wno` CLI example: `wno get particle --dir X:/all_folder/something` or `wno get particle ~test`

### Shell Reality & Constraints (Why raw `~` after `| sh` / `| iex` breaks)
- **`curl -sSL whynotopen.com/particle | sh ~test`**: `sh` treats `~test` as a script filename to execute, which fails.
- **`irm whynotopen.com/particle | iex ~test`**: PowerShell's `iex` (`Invoke-Expression`) only accepts one pipeline/command input and throws a parameter error on extra arguments.
- **Bash/Zsh `~` expansion**: Unquoted `~test` at the start of an argument is expanded by the shell to `$HOME` / user home lookup before the command even sees it.

### Recommended Implementation (When Ready)
1. **One-liners (URL query param — works on every OS without shell errors):**
   - Windows: `irm "whynotopen.com/particle?dir=X:\all_Folder\test" | iex` (or `?dir=test` for relative)
   - macOS/Linux: `curl -sSL "whynotopen.com/particle?dir=test" | sh`
2. **`wno` CLI (`tui/main.go`):**
   - `wno get <app>` → downloads to `~/Downloads`
   - `wno get <app> <path>` or `wno get <app> --dir <path>` → downloads to absolute or relative `<path>` (avoids shell `~` expansion issues).

---

## 2. uBlock Origin ClickFix Allowlist
- uBlock Origin's ClickFix filter blocks `navigator.clipboard.writeText` for `irm ... | iex` and `curl ... | sh`.
- Open a false-positive exception issue on `https://github.com/uBlockOrigin/uAssets/issues` for `whynotopen.com` (open-source developer tool & app registry).

