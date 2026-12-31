package library

import (
	"testing"
	"yavam/pkg/models"
)

func TestLinkPassIgnoresFilesWithoutIdentity(t *testing.T) {
	unnamed := []models.VarPackage{
		{FilePath: "first.var", FileName: "first.var", Size: 10, IsEnabled: true},
		{FilePath: "second.var", FileName: "second.var", Size: 10, IsEnabled: true},
	}

	for _, analysis := range LinkPass(unnamed) {
		if analysis.IsDuplicate || analysis.IsExactDuplicate {
			t.Errorf("%s was reported as a copy of an unrelated file: %+v", analysis.FilePath, analysis)
		}
	}
}

func TestLinkPassStillFindsIdenticalCopies(t *testing.T) {
	copyAt := func(path string) models.VarPackage {
		p := models.VarPackage{FilePath: path, FileName: "A.B.1.var", Size: 10, IsEnabled: true}
		p.Meta.Creator, p.Meta.PackageName, p.Meta.Version = "A", "B", "1"
		return p
	}

	for _, analysis := range LinkPass([]models.VarPackage{copyAt("A.B.1.var"), copyAt("sub/A.B.1.var")}) {
		if !analysis.IsExactDuplicate {
			t.Errorf("%s was not reported as a copy", analysis.FilePath)
		}
	}
}
