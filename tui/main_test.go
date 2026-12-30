package main

import (
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"

	tea "github.com/charmbracelet/bubbletea"
)

func TestCatalogBannerAnalyticsMouseAndUpdate(t *testing.T) {
	catalogPath := filepath.Join("..", "frontend", "public", "catalog.json")
	analyticsPath := filepath.Join("..", "frontend", "public", "analytics.json")
	t.Setenv("WNO_CATALOG", catalogPath)
	t.Setenv("WNO_ANALYTICS", analyticsPath)

	items, err := loadCatalog()
	if err != nil {
		t.Fatalf("loadCatalog failed: %v", err)
	}
	snap := loadAnalytics()
	if snap.Packages["bunpm"].Total != 980 {
		t.Fatalf("expected bunpm total 980, got %+v", snap.Packages["bunpm"])
	}

	// Include inline app item for detail/analytics test
	items = append(items, Item{
		Name:      "particle",
		Kind:      "app",
		Title:     "Particle",
		Tagline:   "Cross-platform app.",
		Version:   "v1.0.0",
		Platforms: []string{"windows", "macos", "linux", "android"},
	})

	m := newModel(items, snap)
	home := m.View()
	if !strings.Contains(home, "██╗") {
		t.Fatalf("expected ASCII banner in home view")
	}

	// Filter to apps and search particle
	m.filter = filterApps
	m.query = "particle"
	found := m.filtered()
	if len(found) != 1 || found[0].Name != "particle" {
		t.Fatalf("expected single match 'particle', got %+v", found)
	}

	// Click first list row (headerLines)
	m.rebuildHits()
	updated, _ := m.Update(tea.MouseMsg{X: 4, Y: headerLines, Button: tea.MouseButtonLeft, Action: tea.MouseActionPress})
	m2 := updated.(model)
	if m2.detail == nil || m2.detail.Name != "particle" {
		t.Fatalf("expected mouse click to open particle detail, got %+v", m2.detail)
	}
	detailView := m2.View()
	if !strings.Contains(detailView, "Total: 1240") {
		t.Fatalf("expected analytics in detail view, got: %s", detailView)
	}

	// Mocked release check (newer version available)
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"tag_name":"v1.2.0"}`))
	}))
	defer srv.Close()

	tag, hasUpdate, err := checkLatestRelease(srv.URL, "v1.0.0")
	if err != nil || !hasUpdate || tag != "v1.2.0" {
		t.Fatalf("unexpected update check result: tag=%s hasUpdate=%v err=%v", tag, hasUpdate, err)
	}
	_, hasUpdate2, err := checkLatestRelease(srv.URL, "v1.2.0")
	if err != nil || hasUpdate2 {
		t.Fatalf("expected already up to date, got hasUpdate=%v err=%v", hasUpdate2, err)
	}

	// Oversized file guard
	big := filepath.Join(t.TempDir(), "big.json")
	if err := os.WriteFile(big, make([]byte, maxPayloadSize+10), 0o600); err != nil {
		t.Fatalf("write big file: %v", err)
	}
	t.Setenv("WNO_CATALOG", big)
	if _, err := loadCatalog(); err == nil {
		t.Fatalf("expected error for oversized catalog")
	}
}
