package utils

import (
	"encoding/json"
	"os"
	"testing"
)

func TestDependenciesAreReadAsTheTableSays(t *testing.T) {
	var table struct {
		IDs []struct {
			ID, Family, Wanted string
			Builtin            bool
		}
		Versions []struct {
			Wanted       string
			Fits, Others []int
		}
	}
	data, err := os.ReadFile("testdata/dependencies.json")
	if err != nil {
		t.Fatal(err)
	}
	if err := json.Unmarshal(data, &table); err != nil || len(table.IDs) == 0 || len(table.Versions) == 0 {
		t.Fatalf("no cases: %v", err)
	}
	for _, c := range table.IDs {
		if family, wanted := SplitDependency(c.ID); family != c.Family || wanted != c.Wanted || IsBuiltinDependency(c.ID) != c.Builtin {
			t.Errorf("%q: %q, %q, built in %v", c.ID, family, wanted, IsBuiltinDependency(c.ID))
		}
	}
	for _, c := range table.Versions {
		for _, version := range c.Fits {
			if !VersionFits(version, c.Wanted) {
				t.Errorf("%d should fit %q", version, c.Wanted)
			}
		}
		for _, version := range c.Others {
			if VersionFits(version, c.Wanted) {
				t.Errorf("%d should not fit %q", version, c.Wanted)
			}
		}
	}
}
