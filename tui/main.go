package main

import (
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"runtime"
	"strings"
	"time"

	tea "github.com/charmbracelet/bubbletea"
	"github.com/charmbracelet/lipgloss"
)

const (
	appVersion     = "v1.0.0"
	catalogURL     = "https://whynotopen.com/catalog.json"
	analyticsURL   = "https://whynotopen.com/analytics.json"
	latestRelease  = "https://api.github.com/repos/TRUCE-and-PEACE/whynotopen/releases/latest"
	maxPayloadSize = 5 << 20 // 5 MiB hard cap
)

const wnoBanner = `
██╗    ██╗███╗   ██╗ ██████╗
██║    ██║████╗  ██║██╔═══██╗
██║ █╗ ██║██╔██╗ ██║██║   ██║
██║███╗██║██║╚██╗██║██║   ██║
╚███╔███╔╝██║ ╚████║╚██████╔╝
 ╚══╝╚══╝ ╚═╝  ╚═══╝ ╚═════╝`

type Item struct {
	Name      string   `json:"name"`
	Kind      string   `json:"kind"`
	Title     string   `json:"title"`
	Tagline   string   `json:"tagline"`
	Version   string   `json:"version"`
	Tags      []string `json:"tags"`
	Platforms []string `json:"platforms"`
	Homepage  string   `json:"homepage"`
}

type PkgStats struct {
	Weekly    int            `json:"weekly"`
	Monthly   int            `json:"monthly"`
	Total     int            `json:"total"`
	Platforms map[string]int `json:"platforms"`
}

type AnalyticsSnapshot struct {
	GeneratedAt string              `json:"generatedAt"`
	ThroughDay  string              `json:"throughDay"`
	Packages    map[string]PkgStats `json:"packages"`
}

func (it Item) effectiveKind() string {
	if it.Kind == "app" {
		return "app"
	}
	return "tool"
}

func defaultPlatform() string {
	switch runtime.GOOS {
	case "windows":
		return "windows"
	case "darwin":
		return "macos"
	default:
		return "linux"
	}
}

func readBounded(r io.Reader) ([]byte, error) {
	data, err := io.ReadAll(io.LimitReader(r, maxPayloadSize+1))
	if err != nil {
		return nil, err
	}
	if len(data) > maxPayloadSize {
		return nil, fmt.Errorf("payload exceeds %d byte limit", maxPayloadSize)
	}
	return data, nil
}

func readSource(envKey, url string) ([]byte, error) {
	if local := strings.TrimSpace(os.Getenv(envKey)); local != "" {
		f, err := os.Open(local)
		if err != nil {
			return nil, fmt.Errorf("open %s: %w", envKey, err)
		}
		defer f.Close()
		return readBounded(f)
	}
	client := &http.Client{Timeout: 10 * time.Second}
	resp, err := client.Get(url)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("HTTP %d", resp.StatusCode)
	}
	return readBounded(resp.Body)
}

func loadCatalog() ([]Item, error) {
	data, err := readSource("WNO_CATALOG", catalogURL)
	if err != nil {
		return nil, fmt.Errorf("load catalog: %w", err)
	}
	var items []Item
	if err := json.Unmarshal(data, &items); err != nil {
		return nil, fmt.Errorf("parse catalog JSON: %w", err)
	}
	return items, nil
}

func loadAnalytics() AnalyticsSnapshot {
	data, err := readSource("WNO_ANALYTICS", analyticsURL)
	if err != nil {
		return AnalyticsSnapshot{}
	}
	var snap AnalyticsSnapshot
	if err := json.Unmarshal(data, &snap); err != nil {
		return AnalyticsSnapshot{}
	}
	return snap
}

func selfUpdateCmd(platform string) string {
	if platform == "windows" {
		return "irm whynotopen.com/wno | iex"
	}
	return "curl -sSL whynotopen.com/wno | sh"
}

func checkLatestRelease(apiURL string, current string) (latest string, hasUpdate bool, err error) {
	client := &http.Client{Timeout: 10 * time.Second}
	req, err := http.NewRequest(http.MethodGet, apiURL, nil)
	if err != nil {
		return "", false, err
	}
	req.Header.Set("User-Agent", "wno-tui/"+current)
	req.Header.Set("Accept", "application/vnd.github+json")
	resp, err := client.Do(req)
	if err != nil {
		return "", false, err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return "", false, fmt.Errorf("release check HTTP %d", resp.StatusCode)
	}
	body, err := readBounded(resp.Body)
	if err != nil {
		return "", false, err
	}
	var rel struct {
		TagName string `json:"tag_name"`
	}
	if err := json.Unmarshal(body, &rel); err != nil {
		return "", false, err
	}
	tag := strings.TrimSpace(rel.TagName)
	if tag == "" {
		return "", false, fmt.Errorf("empty tag_name")
	}
	return tag, tag != current, nil
}

func itemCommand(it Item, platform string) string {
	if it.effectiveKind() == "app" {
		if platform == "windows" {
			return fmt.Sprintf(`iwr "https://whynotopen.com/api/download/%s?platform=windows" -OutFile "$HOME\Downloads\%s-setup.exe"`, it.Name, it.Name)
		}
		return fmt.Sprintf(`curl -sSL "https://whynotopen.com/api/download/%s?platform=%s" -LOJ --output-dir ~/Downloads`, it.Name, platform)
	}
	if platform == "windows" {
		return fmt.Sprintf("irm whynotopen.com/%s | iex", it.Name)
	}
	return fmt.Sprintf("curl -sSL whynotopen.com/%s | sh", it.Name)
}

var (
	accent      = lipgloss.Color("#b5f23d")
	mutedColor  = lipgloss.Color("#888888")
	borderColor = lipgloss.Color("#333333")

	bannerStyle = lipgloss.NewStyle().Foreground(accent).Bold(true)
	brandStyle  = lipgloss.NewStyle().Bold(true).Foreground(lipgloss.Color("#000000")).Background(accent).Padding(0, 1)
	tabActive   = lipgloss.NewStyle().Bold(true).Foreground(lipgloss.Color("#000000")).Background(accent).Padding(0, 2)
	rowActive   = lipgloss.NewStyle().Bold(true).Foreground(accent)
	mutedStyle  = lipgloss.NewStyle().Foreground(mutedColor)
	panelStyle  = lipgloss.NewStyle().Border(lipgloss.RoundedBorder()).BorderForeground(borderColor).Padding(1, 2)
	btnPrimary  = lipgloss.NewStyle().Bold(true).Foreground(lipgloss.Color("#000000")).Background(accent).Padding(0, 2)
	btnGhost    = lipgloss.NewStyle().Foreground(lipgloss.Color("#eeeeee")).Border(lipgloss.RoundedBorder()).BorderForeground(borderColor).Padding(0, 1)
)

type filterMode int

const (
	filterAll filterMode = iota
	filterTools
	filterApps
)

var filterLabels = []string{"All", "Tools", "Apps"}

const (
	headerLines = 9 // ASCII banner + subtitle + blank + tabs/search + blank + count
)

type hitRect struct {
	x, y, w, h int
	action     string
	arg        int
}

type model struct {
	items     []Item
	analytics AnalyticsSnapshot
	filter    filterMode
	query     string
	searching bool
	cursor    int
	scroll    int
	detail    *Item
	platform  string
	status    string
	width     int
	height    int
	hits      []hitRect
}

func newModel(items []Item, analytics AnalyticsSnapshot) model {
	return model{
		items:     items,
		analytics: analytics,
		platform:  defaultPlatform(),
		width:     96,
		height:    32,
		hits:      make([]hitRect, 0, 32),
	}
}

func (m model) filtered() []Item {
	q := strings.ToLower(strings.TrimSpace(m.query))
	out := make([]Item, 0, len(m.items))
	for _, it := range m.items {
		if m.filter == filterTools && it.effectiveKind() != "tool" {
			continue
		}
		if m.filter == filterApps && it.effectiveKind() != "app" {
			continue
		}
		if q != "" && !strings.Contains(strings.ToLower(it.Name), q) && !strings.Contains(strings.ToLower(it.Tagline), q) {
			continue
		}
		out = append(out, it)
	}
	return out
}

func (m *model) openItem(it Item) {
	cp := it
	m.detail = &cp
	m.status = ""
	if it.effectiveKind() == "app" && len(it.Platforms) > 0 {
		for _, p := range it.Platforms {
			if p == m.platform {
				return
			}
		}
		m.platform = it.Platforms[0]
		return
	}
	m.platform = defaultPlatform()
}

func (m model) platformsForDetail() []string {
	if m.detail == nil {
		return nil
	}
	if m.detail.effectiveKind() == "app" && len(m.detail.Platforms) > 0 {
		return m.detail.Platforms
	}
	return []string{"windows", "macos", "linux"}
}

func (m *model) rebuildHits() {
	m.hits = m.hits[:0]
	if m.detail != nil {
		m.hits = append(m.hits, hitRect{x: 0, y: 2, w: 12, h: 1, action: "back"})
		x := 0
		for i, p := range m.platformsForDetail() {
			w := len(p) + 4
			m.hits = append(m.hits, hitRect{x: x, y: 8, w: w, h: 1, action: "platform", arg: i})
			x += w + 1
		}
		m.hits = append(m.hits, hitRect{x: 0, y: 13, w: 28, h: 1, action: "action"})
		return
	}
	x := 0
	for i, lbl := range filterLabels {
		w := len(lbl) + 4
		m.hits = append(m.hits, hitRect{x: x, y: headerLines - 2, w: w, h: 1, action: "tab", arg: i})
		x += w + 1
	}
	list := m.filtered()
	visible := m.listHeight()
	for i := 0; i < visible && m.scroll+i < len(list); i++ {
		m.hits = append(m.hits, hitRect{x: 0, y: headerLines + i, w: m.width, h: 1, action: "row", arg: m.scroll + i})
	}
}

func (m model) listHeight() int {
	h := m.height - (headerLines + 4)
	if h < 5 {
		return 5
	}
	return h
}

func (m model) Init() tea.Cmd { return nil }

func (m model) Update(msg tea.Msg) (tea.Model, tea.Cmd) {
	switch msg := msg.(type) {
	case tea.WindowSizeMsg:
		m.width = msg.Width
		m.height = msg.Height
	case tea.MouseMsg:
		if msg.Action == tea.MouseActionPress && msg.Button == tea.MouseButtonWheelUp && m.detail == nil {
			if m.cursor > 0 {
				m.cursor--
			}
		} else if msg.Action == tea.MouseActionPress && msg.Button == tea.MouseButtonWheelDown && m.detail == nil {
			if m.cursor+1 < len(m.filtered()) {
				m.cursor++
			}
		} else if msg.Action == tea.MouseActionPress && msg.Button == tea.MouseButtonLeft {
			m.rebuildHits()
			for _, h := range m.hits {
				if msg.X >= h.x && msg.X < h.x+h.w && msg.Y >= h.y && msg.Y < h.y+h.h {
					switch h.action {
					case "tab":
						m.filter = filterMode(h.arg)
						m.cursor = 0
						m.scroll = 0
					case "row":
						list := m.filtered()
						if h.arg >= 0 && h.arg < len(list) {
							m.cursor = h.arg
							m.openItem(list[h.arg])
						}
					case "back":
						m.detail = nil
						m.status = ""
					case "platform":
						plats := m.platformsForDetail()
						if h.arg >= 0 && h.arg < len(plats) {
							m.platform = plats[h.arg]
							m.status = ""
						}
					case "action":
						if m.detail != nil {
							m.status = "Ready: " + itemCommand(*m.detail, m.platform)
						}
					}
					break
				}
			}
		}
	case tea.KeyMsg:
		k := msg.String()
		if k == "ctrl+c" || (k == "q" && !m.searching) {
			return m, tea.Quit
		}
		if m.searching {
			switch k {
			case "esc", "enter":
				m.searching = false
			case "backspace":
				if len(m.query) > 0 {
					r := []rune(m.query)
					m.query = string(r[:len(r)-1])
					m.cursor = 0
					m.scroll = 0
				}
			default:
				if len([]rune(k)) == 1 {
					m.query += k
					m.cursor = 0
					m.scroll = 0
				}
			}
			break
		}
		if k == "u" {
			m.status = "Update cmd: " + selfUpdateCmd(defaultPlatform())
			break
		}
		if m.detail != nil {
			switch k {
			case "esc", "backspace":
				m.detail = nil
				m.status = ""
			case "enter":
				m.status = "Ready: " + itemCommand(*m.detail, m.platform)
			case "left", "h", "right", "l":
				plats := m.platformsForDetail()
				idx := 0
				for i, p := range plats {
					if p == m.platform {
						idx = i
						break
					}
				}
				if k == "left" || k == "h" {
					idx = (idx - 1 + len(plats)) % len(plats)
				} else {
					idx = (idx + 1) % len(plats)
				}
				m.platform = plats[idx]
				m.status = ""
			}
			break
		}
		switch k {
		case "/":
			m.searching = true
		case "tab":
			m.filter = (m.filter + 1) % 3
			m.cursor = 0
			m.scroll = 0
		case "up", "k":
			if m.cursor > 0 {
				m.cursor--
			}
		case "down", "j":
			if m.cursor+1 < len(m.filtered()) {
				m.cursor++
			}
		case "enter":
			list := m.filtered()
			if m.cursor >= 0 && m.cursor < len(list) {
				m.openItem(list[m.cursor])
			}
		case "esc":
			if m.query != "" {
				m.query = ""
				m.cursor = 0
				m.scroll = 0
			}
		}
	}

	vis := m.listHeight()
	if m.cursor < m.scroll {
		m.scroll = m.cursor
	}
	if m.cursor >= m.scroll+vis {
		m.scroll = m.cursor - vis + 1
	}
	m.rebuildHits()
	return m, nil
}

func (m model) View() string {
	var b strings.Builder

	if m.detail != nil {
		b.WriteString(brandStyle.Render("WNO") + " " + mutedStyle.Render("whynotopen.com/"+m.detail.Name+" · "+appVersion) + "\n\n")
		it := *m.detail
		b.WriteString(btnGhost.Render("← Back") + "\n\n")
		title := it.Title
		if title == "" {
			title = it.Name
		}
		kindLbl := strings.ToUpper(it.effectiveKind())
		b.WriteString(lipgloss.NewStyle().Bold(true).Render(fmt.Sprintf("%s  (%s · %s)", title, kindLbl, it.Version)) + "\n")
		b.WriteString(mutedStyle.Render(it.Tagline) + "\n\n")

		for _, p := range m.platformsForDetail() {
			if p == m.platform {
				b.WriteString(tabActive.Render(p) + " ")
			} else {
				b.WriteString(mutedStyle.Render("["+p+"]") + " ")
			}
		}
		b.WriteString("\n\n")
		cmd := itemCommand(it, m.platform)
		b.WriteString(panelStyle.Render("$ "+cmd) + "\n")
		actionLabel := "Install Tool"
		if it.effectiveKind() == "app" {
			actionLabel = "Download for " + m.platform
		}
		b.WriteString(btnPrimary.Render(actionLabel) + "\n")
		if stats, ok := m.analytics.Packages[it.Name]; ok {
			b.WriteString("\n" + mutedStyle.Render(fmt.Sprintf("Downloads (through %s):  7d: %d  ·  30d: %d  ·  Total: %d", m.analytics.ThroughDay, stats.Weekly, stats.Monthly, stats.Total)) + "\n")
		}
		if m.status != "" {
			b.WriteString("\n" + lipgloss.NewStyle().Foreground(accent).Render(m.status) + "\n")
		}
		b.WriteString("\n" + mutedStyle.Render("Esc back · ←/→ platform · Enter/Click action · u update · q quit"))
		return b.String()
	}

	b.WriteString(bannerStyle.Render(strings.TrimPrefix(wnoBanner, "\n")) + "\n")
	b.WriteString(mutedStyle.Render("  Zero-sudo tools & direct apps · whynotopen.com · "+appVersion) + "\n\n")

	for i, lbl := range filterLabels {
		if filterMode(i) == m.filter {
			b.WriteString(tabActive.Render(lbl) + " ")
		} else {
			b.WriteString(mutedStyle.Render("["+lbl+"]") + " ")
		}
	}
	searchTxt := m.query
	if searchTxt == "" {
		searchTxt = "press / to search"
	}
	if m.searching {
		searchTxt = m.query + "_"
	}
	b.WriteString("   " + mutedStyle.Render("Search: ") + searchTxt + "\n\n")

	list := m.filtered()
	b.WriteString(mutedStyle.Render(fmt.Sprintf("%d of %d items", len(list), len(m.items))) + "\n")
	vis := m.listHeight()
	for i := 0; i < vis && m.scroll+i < len(list); i++ {
		idx := m.scroll + i
		it := list[idx]
		badge := "tool"
		if it.effectiveKind() == "app" {
			badge = "app:" + strings.Join(it.Platforms, ",")
		}
		line := fmt.Sprintf("%-14s %-8s %-28s %s", it.Name, it.Version, badge, it.Tagline)
		if idx == m.cursor {
			b.WriteString(rowActive.Render("> "+line) + "\n")
		} else {
			b.WriteString("  " + line + "\n")
		}
	}
	if len(list) == 0 {
		b.WriteString(mutedStyle.Render("  No matching tools or apps.\n"))
	}
	if m.status != "" {
		b.WriteString("\n" + lipgloss.NewStyle().Foreground(accent).Render(m.status) + "\n")
	}
	b.WriteString("\n" + mutedStyle.Render("Click/Enter open · Tab filter · / search · u update · ↑/↓ wheel scroll · q quit"))
	return b.String()
}

func main() {
	if len(os.Args) > 1 {
		switch os.Args[1] {
		case "--version", "-v":
			fmt.Printf("wno %s\n", appVersion)
			return
		case "update":
			tag, hasUpdate, err := checkLatestRelease(latestRelease, appVersion)
			if err != nil {
				fmt.Fprintf(os.Stderr, "update check failed: %v\n", err)
				os.Exit(1)
			}
			if !hasUpdate {
				fmt.Printf("wno %s is already up to date.\n", appVersion)
				return
			}
			fmt.Printf("New version available: %s (current: %s)\nRun: %s\n", tag, appVersion, selfUpdateCmd(defaultPlatform()))
			return
		}
	}

	items, err := loadCatalog()
	if err != nil {
		fmt.Fprintf(os.Stderr, "error: %v\n", err)
		os.Exit(1)
	}
	if len(os.Args) > 1 && os.Args[1] == "--list" {
		for _, it := range items {
			plats := ""
			if len(it.Platforms) > 0 {
				plats = " [" + strings.Join(it.Platforms, ",") + "]"
			}
			fmt.Printf("%-14s %-5s %-8s%s\n", it.Name, it.effectiveKind(), it.Version, plats)
		}
		return
	}
	snap := loadAnalytics()
	p := tea.NewProgram(newModel(items, snap), tea.WithAltScreen(), tea.WithMouseCellMotion())
	if _, err := p.Run(); err != nil {
		fmt.Fprintf(os.Stderr, "error: %v\n", err)
		os.Exit(1)
	}
}
