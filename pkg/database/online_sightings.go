package database

import "strings"

// OnlineSighting is a package version that an online source had, or named in its list.
type OnlineSighting struct {
	// ID is the file name without its suffix, such as "Creator.Name.3".
	ID         string
	ResourceID int
	// LastSeenAt is in Unix seconds, and 0 if the source only named it.
	LastSeenAt int64
}

// OnlineSightings returns what is remembered of a source, by lower-case id.
func (db *DB) OnlineSightings(source string) (map[string]OnlineSighting, error) {
	rows, err := db.conn.Query(`SELECT package_key, package_id, resource_id, last_seen_at FROM online_sightings WHERE source = ?`, source)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	sightings := make(map[string]OnlineSighting)
	for rows.Next() {
		var key string
		var sighting OnlineSighting
		if err := rows.Scan(&key, &sighting.ID, &sighting.ResourceID, &sighting.LastSeenAt); err != nil {
			return nil, err
		}
		sightings[key] = sighting
	}
	return sightings, rows.Err()
}

// RememberOnline stores sightings. An earlier date is never lost to a later look that
// found nothing.
func (db *DB) RememberOnline(source string, sightings []OnlineSighting) error {
	if len(sightings) == 0 {
		return nil
	}
	tx, err := db.conn.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	statement, err := tx.Prepare(`
		INSERT INTO online_sightings (source, package_key, package_id, resource_id, last_seen_at) VALUES (?, ?, ?, ?, ?)
		ON CONFLICT (source, package_key) DO UPDATE SET
			resource_id  = CASE WHEN excluded.resource_id > 0 THEN excluded.resource_id ELSE resource_id END,
			last_seen_at = MAX(last_seen_at, excluded.last_seen_at)`)
	if err != nil {
		return err
	}
	defer statement.Close()
	for _, sighting := range sightings {
		if _, err := statement.Exec(source, strings.ToLower(sighting.ID), sighting.ID, sighting.ResourceID, sighting.LastSeenAt); err != nil {
			return err
		}
	}
	return tx.Commit()
}

// PackageFile is where a readable package lies.
type PackageFile struct {
	LibraryPath string
	RelPath     string
	FileName    string
}

// ReadablePackageFiles lists the packages of every library, without the corrupt ones.
func (db *DB) ReadablePackageFiles() ([]PackageFile, error) {
	rows, err := db.conn.Query(`
		SELECT l.path, p.rel_path, p.file_name FROM packages p
		JOIN libraries l ON p.library_id = l.id WHERE p.is_corrupt = 0`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var files []PackageFile
	for rows.Next() {
		var file PackageFile
		if err := rows.Scan(&file.LibraryPath, &file.RelPath, &file.FileName); err != nil {
			return nil, err
		}
		files = append(files, file)
	}
	return files, rows.Err()
}
