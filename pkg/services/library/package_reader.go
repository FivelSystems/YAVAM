package library

import (
	"os"
	"strings"

	"yavam/pkg/cache"
	"yavam/pkg/models"
	"yavam/pkg/parser"
)

const unknownPackageType = "Other"

// readPackage opens the package file and completes base, which holds what its
// name and the file system tell. Covers go to the thumbnail cache and never into
// the result: the interface asks for the ones it shows.
func readPackage(base models.VarPackage, thumbnails *cache.ThumbnailCache, parse metadataParser) models.VarPackage {
	var fileInfo os.FileInfo
	hasThumbnail := false
	if thumbnails != nil {
		if info, err := os.Stat(base.FilePath); err == nil {
			fileInfo = info
			hasThumbnail = thumbnails.Has(base.FilePath, info.ModTime(), info.Size())
		}
	}

	meta, freshThumbnail, categories, err := parse(base.FilePath, parser.ParseOptions{ExtractThumbnail: !hasThumbnail})
	if err != nil {
		base.Type = unknownPackageType
		base.IsCorrupt = true
		return base
	}

	base.Meta = completeMeta(meta, base.Meta)
	base.LicenseType = meta.LicenseType

	sortCategories(categories)
	base.Categories = categories
	base.Type = unknownPackageType
	if len(categories) > 0 {
		base.Type = categories[0]
	}

	base.Tags = make([]string, 0, len(meta.Tags))
	for _, tag := range meta.Tags {
		base.Tags = append(base.Tags, strings.ToLower(tag))
	}

	if !hasThumbnail && len(freshThumbnail) > 0 {
		hasThumbnail = true
		if fileInfo != nil {
			_ = thumbnails.Set(base.FilePath, fileInfo.ModTime(), fileInfo.Size(), freshThumbnail)
		}
	}
	base.HasThumbnail = hasThumbnail
	base.ThumbnailBase64 = ""
	return base
}

// completeMeta fills what meta.json leaves out with what the file name says.
func completeMeta(meta, named models.MetaJSON) models.MetaJSON {
	if meta.Creator == "" {
		meta.Creator = named.Creator
	}
	if meta.PackageName == "" {
		meta.PackageName = named.PackageName
	}
	if meta.Version == "" {
		meta.Version = named.Version
	}
	return meta
}
