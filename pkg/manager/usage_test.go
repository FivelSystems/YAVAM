package manager

import (
	"context"
	"path/filepath"
	"slices"
	"testing"
	"time"

	"yavam/pkg/models"
	"yavam/pkg/services/library"
)

func usageFor(t *testing.T, m *Manager, viewer Viewer) Usage {
	t.Helper()
	usage, err := m.UsageFor(viewer)
	if err != nil {
		t.Fatal(err)
	}
	return usage
}

func markScanned(t *testing.T, m *Manager, library string) {
	t.Helper()
	id, _, err := m.db.LibraryID(library)
	if err != nil {
		t.Fatal(err)
	}
	if err := m.db.MarkLibraryScanned(id, time.Now().Unix()); err != nil {
		t.Fatal(err)
	}
}

func TestUsageSaysWhatOwnFilesUseAndWhatIsMissing(t *testing.T) {
	m, root, game, _ := managerWithGame(t)
	packages, archive := filepath.Join(game, "AddonPackages"), filepath.Join(root, "Archive")
	hair := writePackageFile(t, filepath.Join(packages, "A.Hair.4.var"), `{"creatorName":"A","packageName":"Hair"}`)
	skin := writePackageFile(t, filepath.Join(archive, "A.Skin.1.var"), `{"creatorName":"A","packageName":"Skin"}`)
	if err := m.AddLibrary(archive); err != nil {
		t.Fatal(err)
	}
	writeOwnFile(t, filepath.Join(game, "Saves", "scene", "Skin.json"), `"A.Skin.latest:/x" "A.NotHere.1:/x"`)
	m.packageFilesChanged([]string{hair, skin})

	if usage := usageFor(t, m, m.HostViewer()); usage.Gap != UnreadLibraries || len(usage.UnreadIn) != 2 {
		t.Errorf("no library was scanned: %+v", usage)
	}
	markScanned(t, m, packages)
	device := Viewer{Libraries: []models.Library{{Path: packages}}}
	if usage := usageFor(t, m, device); usage.Gap != UnreadLibraries || len(usage.UnreadIn) != 0 {
		t.Errorf("a device must not learn about a library it cannot open: %+v", usage)
	}
	markScanned(t, m, archive)

	m.ownFiles.ReadNow(m.GetLibraries())
	if usage := usageFor(t, m, m.HostViewer()); usage.Gap != NoGap || !usage.IsOwnChecked || !slices.Equal(usage.OwnFamilies, []string{"a.hair", "a.skin"}) {
		t.Errorf("%+v", usage)
	}
	if usage := usageFor(t, m, device); !slices.Equal(usage.OwnFamilies, []string{"a.hair"}) {
		t.Errorf("a device learns only about packages it can see: %+v", usage)
	}
	device.ClosedFoldersIn = func(string) []string { return []string{packages} }
	if usage := usageFor(t, m, device); len(usage.OwnFamilies) != 0 {
		t.Errorf("a closed folder: %+v", usage)
	}

	if err := m.ReadOwnFiles(game, false); err != nil {
		t.Fatal(err)
	}
	if usage := usageFor(t, m, m.HostViewer()); usage.Gap != NoGap || usage.IsOwnChecked || len(usage.OwnFamilies) != 0 {
		t.Errorf("own files are not read: %+v", usage)
	}
}

func TestTheEndOfAScanTellsToAskAgain(t *testing.T) {
	m, _, game, _ := managerWithGame(t)
	packages := filepath.Join(game, "AddonPackages")
	gaps := make(chan UsageGap, 16)
	m.OnOwnFilesChanged = func() {
		usage, err := m.UsageFor(m.HostViewer())
		if err != nil {
			t.Error(err)
		}
		gaps <- usage.Gap
	}
	ignore := func(models.VarPackage) {}
	if err := m.ScanFull(context.Background(), packages, ignore, ignore, func([]library.PackageAnalysis) {}, func(library.ScanStageProgress) {}); err != nil {
		t.Fatal(err)
	}
	deadline := time.After(10 * time.Second)
	for {
		select {
		case gap := <-gaps:
			if gap == NoGap {
				return
			}
		case <-deadline:
			t.Fatal("nobody was told that everything is read")
		}
	}
}

func TestUsageWhileOwnFilesAreNotReadYet(t *testing.T) {
	m, _, game, _ := managerWithGame(t)
	markScanned(t, m, filepath.Join(game, "AddonPackages"))
	if usage := usageFor(t, m, m.HostViewer()); usage.Gap != UnreadOwnFiles {
		t.Errorf("%+v", usage)
	}
}
