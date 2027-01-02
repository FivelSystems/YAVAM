package database

import "yavam/pkg/utils"

// OwnFileChoice is what the user decided about the own files in one folder.
type OwnFileChoice struct {
	Path   string
	IsRead bool
}

// OwnFileChoices returns the folders the user decided about.
func (db *DB) OwnFileChoices() ([]OwnFileChoice, error) {
	rows, err := db.conn.Query(`SELECT path, is_read FROM own_file_choices ORDER BY path_norm`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var choices []OwnFileChoice
	for rows.Next() {
		var choice OwnFileChoice
		if err := rows.Scan(&choice.Path, &choice.IsRead); err != nil {
			return nil, err
		}
		choices = append(choices, choice)
	}
	return choices, rows.Err()
}

// SetOwnFileChoice stores a decision about a folder.
func (db *DB) SetOwnFileChoice(choice OwnFileChoice) error {
	_, err := db.conn.Exec(`
		INSERT INTO own_file_choices (path_norm, path, is_read) VALUES (?, ?, ?)
		ON CONFLICT (path_norm) DO UPDATE SET path = excluded.path, is_read = excluded.is_read`,
		utils.CanonPath(choice.Path), choice.Path, choice.IsRead)
	return err
}

// ForgetOwnFileChoice returns a folder to how it is without a decision.
func (db *DB) ForgetOwnFileChoice(path string) error {
	_, err := db.conn.Exec(`DELETE FROM own_file_choices WHERE path_norm = ?`, utils.CanonPath(path))
	return err
}
