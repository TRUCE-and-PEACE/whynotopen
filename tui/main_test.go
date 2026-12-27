package main

import (
	"os"
	"path/filepath"
	"strings"
	"testing"

	tea "github.com/charmbracelet/bubbletea"
)

func TestCatalogLoadFilterMouseAndCommands(t *testing.T) {
	catalogPath := filepath.Join("..", "frontend", "public", "catalog.json")
	if _, err := os.Stat(catalogPath); err != nil {
		t.Fatalf("missing catalog at %s: %v", catalogPath, err)
	}
	t.Setenv("WNO_CATALOG", catalogPath)

	items, err := loadCatalog()
	if err != nil {
		t.Fatalf("loadCatalog failed: %v", err)
	}
	if len(items) == 0 {
		t.Fatalf("expected at least 1 tool in catalog")
	}

	// Include an inline app item so test stays independent of live app repos.
	items = append(items, Item{
		Name:      "demoapp",
		Kind:      "app",
		Title:     "DemoApp",
		Tagline:   "Inline mock app for TUI test.",
		Version:   "v1.0.0",
		Platforms: []string{"windows", "macos", "linux", "android"},
	})

	m := newModel(items)
	m.filter = filterApps
	m.query = "demoapp"
	found := m.filtered()
	if len(found) != 1 || found[0].Name != "demoapp" {
		t.Fatalf("expected single match 'demoapp', got %+v", found)
	}

	m.rebuildHits()
	updated, _ := m.Update(tea.MouseMsg{X: 4, Y: 5, Button: tea.MouseButtonLeft, Action: tea.MouseActionPress})
	m2 := updated.(model)
	if m2.detail == nil || m2.detail.Name != "demoapp" {
		t.Fatalf("expected mouse click to open demoapp detail, got %+v", m2.detail)
	}

	if got := itemCommand(*m2.detail, "windows"); !strings.Contains(got, "/api/download/demoapp?platform=windows") {
		t.Fatalf("unexpected windows command: %s", got)
	}
	if got := itemCommand(*m2.detail, "android"); !strings.Contains(got, "/api/download/demoapp?platform=android") {
		t.Fatalf("unexpected android command: %s", got)
	}

	// Oversized catalog guard
	big := filepath.Join(t.TempDir(), "big.json")
	if err := os.WriteFile(big, make([]byte, maxCatalogSize+10), 0o600); err != nil {
		t.Fatalf("write big file: %v", err)
	}
	t.Setenv("WNO_CATALOG", big)
	if _, err := loadCatalog(); err == nil {
		t.Fatalf("expected error for oversized catalog")
	}
}

