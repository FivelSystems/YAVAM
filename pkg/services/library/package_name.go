package library

import (
	"path/filepath"
	"strconv"
	"strings"

	"yavam/pkg/models"
	"yavam/pkg/utils"
)

// identify settles who made a package, what it is called and its version. VaM
// goes by the file name alone, and so does the Hub, so a proper file name wins
// over what meta.json claims: some creators put a version of their own there.
// For any other file name, meta.json comes first and the name fills the gaps.
func identify(meta models.MetaJSON, path string) models.MetaJSON {
	creator, name, version := splitFileName(filepath.Base(path))
	if _, err := strconv.Atoi(version); err == nil {
		meta.Creator, meta.PackageName, meta.Version = creator, name, version
		return meta
	}
	meta.Creator = firstNonEmpty(meta.Creator, creator)
	meta.PackageName = firstNonEmpty(meta.PackageName, name)
	meta.Version = firstNonEmpty(meta.Version, version)
	return meta
}

// splitFileName reads "Creator.Name.3.var". It returns nothing for a name with
// fewer parts.
func splitFileName(fileName string) (creator, name, version string) {
	for _, suffix := range []string{utils.DisabledPackageSuffix, utils.EnabledPackageSuffix} {
		if strings.HasSuffix(strings.ToLower(fileName), suffix) {
			fileName = fileName[:len(fileName)-len(suffix)]
			break
		}
	}
	first, last := strings.Index(fileName, "."), strings.LastIndex(fileName, ".")
	if first <= 0 || last <= first+1 {
		return "", "", ""
	}
	return fileName[:first], fileName[first+1 : last], fileName[last+1:]
}

func firstNonEmpty(values ...string) string {
	for _, value := range values {
		if value != "" {
			return value
		}
	}
	return ""
}
