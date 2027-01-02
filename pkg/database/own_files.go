package database

import (
	"database/sql"
	"errors"
	"slices"

	"yavam/pkg/utils"
)

// OwnFile is a content file of the user, as it was when it was last read.
type OwnFile struct {
	RelPath    string // below the game's folder
	Size       int64
	ModifiedAt int64    // Unix nanoseconds
	Uses       []string // lower-cased ids of packages
}

// OwnFiles returns what is stored about a game. isComplete is false if something
// in it could not be read, or nothing was read yet.
func (db *DB) OwnFiles(game string) (files []OwnFile, isComplete bool, err error) {
	var gameID int64
	err = db.conn.QueryRow(`SELECT id, is_complete FROM own_file_games WHERE path_norm = ?`, utils.CanonPath(game)).Scan(&gameID, &isComplete)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, false, nil
	}
	if err != nil {
		return nil, false, err
	}
	rows, err := db.conn.Query(`
		SELECT f.id, f.rel_path, f.size_bytes, f.modified_at, COALESCE(u.dependency, '')
		FROM own_files f LEFT JOIN own_file_uses u ON u.file_id = f.id
		WHERE f.game_id = ? ORDER BY f.id, u.dependency`, gameID)
	if err != nil {
		return nil, false, err
	}
	defer rows.Close()
	lastID := int64(-1)
	for rows.Next() {
		var id int64
		var file OwnFile
		var use string
		if err := rows.Scan(&id, &file.RelPath, &file.Size, &file.ModifiedAt, &use); err != nil {
			return nil, false, err
		}
		if id != lastID {
			files, lastID = append(files, file), id
		}
		if use != "" {
			last := &files[len(files)-1]
			last.Uses = append(last.Uses, use)
		}
	}
	return files, isComplete, rows.Err()
}

// SaveOwnFiles stores changed files, forgets those that are gone, and records
// whether everything in the game could be read.
func (db *DB) SaveOwnFiles(game string, changed []OwnFile, gone []string, isComplete bool) error {
	tx, err := db.conn.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	var gameID int64
	if err := tx.QueryRow(`
		INSERT INTO own_file_games (path_norm, is_complete) VALUES (?, ?)
		ON CONFLICT (path_norm) DO UPDATE SET is_complete = excluded.is_complete
		RETURNING id`, utils.CanonPath(game), isComplete).Scan(&gameID); err != nil {
		return err
	}
	for _, relPath := range gone {
		if _, err := tx.Exec(`DELETE FROM own_files WHERE game_id = ? AND rel_path = ?`, gameID, relPath); err != nil {
			return err
		}
	}
	for _, file := range changed {
		var fileID int64
		if err := tx.QueryRow(`
			INSERT INTO own_files (game_id, rel_path, size_bytes, modified_at) VALUES (?, ?, ?, ?)
			ON CONFLICT (game_id, rel_path) DO UPDATE SET size_bytes = excluded.size_bytes, modified_at = excluded.modified_at
			RETURNING id`, gameID, file.RelPath, file.Size, file.ModifiedAt).Scan(&fileID); err != nil {
			return err
		}
		if _, err := tx.Exec(`DELETE FROM own_file_uses WHERE file_id = ?`, fileID); err != nil {
			return err
		}
		for _, use := range file.Uses {
			if _, err := tx.Exec(`INSERT INTO own_file_uses (file_id, dependency) VALUES (?, ?)`, fileID, use); err != nil {
				return err
			}
		}
	}
	return tx.Commit()
}

// KeepOwnFilesOf forgets every other game.
func (db *DB) KeepOwnFilesOf(games []string) error {
	kept := make([]string, 0, len(games))
	for _, game := range games {
		kept = append(kept, utils.CanonPath(game))
	}
	stored, err := db.ownFileGames()
	if err != nil {
		return err
	}
	for _, game := range stored {
		if slices.Contains(kept, game) {
			continue
		}
		if _, err := db.conn.Exec(`DELETE FROM own_file_games WHERE path_norm = ?`, game); err != nil {
			return err
		}
	}
	return nil
}

func (db *DB) ownFileGames() ([]string, error) {
	rows, err := db.conn.Query(`SELECT path_norm FROM own_file_games`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var games []string
	for rows.Next() {
		var game string
		if err := rows.Scan(&game); err != nil {
			return nil, err
		}
		games = append(games, game)
	}
	return games, rows.Err()
}
