package database

import "testing"

func TestSummarizeLibraryCountsOnlyItsOwnPackages(t *testing.T) {
	db := tempDB(t)
	for _, row := range []struct {
		library string
		pkg     PackageRow
	}{
		{"C:/one", PackageRow{RelPath: "A.One.1.var", FileName: "A.One.1.var", PackageKey: "a.one.1", SizeBytes: 10}},
		{"C:/one", PackageRow{RelPath: "A.Two.1.var", FileName: "A.Two.1.var", PackageKey: "a.two.1", SizeBytes: 5, IsCorrupt: true}},
		{"C:/two", PackageRow{RelPath: "A.One.1.var", FileName: "A.One.1.var", PackageKey: "a.one.1", SizeBytes: 99}},
	} {
		if err := db.UpsertLibrary(row.library); err != nil {
			t.Fatal(err)
		}
		library, err := ensureLibrary(db.conn, row.library)
		if err != nil {
			t.Fatal(err)
		}
		row.pkg.LibraryID = library
		if err := db.UpsertPackage(row.pkg); err != nil {
			t.Fatal(err)
		}
	}

	summary, err := db.SummarizeLibrary("c:\\One")
	if err != nil {
		t.Fatal(err)
	}
	if summary.Count != 2 || summary.Bytes != 15 || summary.Corrupt != 1 {
		t.Errorf("summary = %+v", summary)
	}

	empty, err := db.SummarizeLibrary("C:/unknown")
	if err != nil || empty.Count != 0 || empty.Bytes != 0 {
		t.Errorf("unknown library: %+v, %v", empty, err)
	}
}
