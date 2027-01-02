package library

import (
	"path/filepath"
	"testing"

	"yavam/pkg/database"
	"yavam/pkg/models"
)

func TestIdentify(t *testing.T) {
	claims := models.MetaJSON{Creator: "Somebody", PackageName: "Else", Version: "1002.0.0.4", Description: "kept"}
	cases := map[string]struct {
		fileName string
		meta     models.MetaJSON
		want     [3]string
	}{
		"the file name wins":            {"creator.Tool.4.var", claims, [3]string{"creator", "Tool", "4"}},
		"also for a disabled file":      {"creator.Tool.4.VAR.Disabled", claims, [3]string{"creator", "Tool", "4"}},
		"a name with dots":              {"creator.Tool.Extra.4.var", claims, [3]string{"creator", "Tool.Extra", "4"}},
		"nothing in meta.json":          {"creator.Tool.4.var", models.MetaJSON{}, [3]string{"creator", "Tool", "4"}},
		"no proper version in the name": {"creator.Tool.4 (1).var", claims, [3]string{"Somebody", "Else", "1002.0.0.4"}},
		"gaps filled from a poor name":  {"creator.Tool.final.var", models.MetaJSON{Creator: "Somebody"}, [3]string{"Somebody", "Tool", "final"}},
		"no package name at all":        {"download.var", claims, [3]string{"Somebody", "Else", "1002.0.0.4"}},
		"only dots":                     {"..1.var", models.MetaJSON{}, [3]string{"", "", ""}},
	}
	for name, c := range cases {
		got := identify(c.meta, filepath.Join("folder", c.fileName))
		if [3]string{got.Creator, got.PackageName, got.Version} != c.want || got.Description != c.meta.Description {
			t.Errorf("%s: got %+v, want %v", name, got, c.want)
		}
	}
}

func TestIndexedPackagesFollowTheirFileName(t *testing.T) {
	row := database.PackageRow{RelPath: "creator.Tool.4.var", FileName: "creator.Tool.4.var", Creator: "creator", PackageName: "Tool", Version: "1002.0.0.4"}
	if got := rowToPackage(row, "library").Meta.Version; got != "4" {
		t.Errorf("an index from before says version %q", got)
	}
}
