package utils

import (
	"fmt"
	"strings"
	"unicode"
	"unicode/utf8"
)

const maxLoggedValueLength = 64

// PrintableText drops control and format characters (zero-width, bidi overrides)
// from client-supplied text and caps its length.
func PrintableText(value string) string {
	printable := strings.Map(func(r rune) rune {
		if unicode.IsControl(r) || unicode.Is(unicode.Cf, r) || r == utf8.RuneError {
			return -1
		}
		return r
	}, value)

	if utf8.RuneCountInString(printable) > maxLoggedValueLength {
		printable = string([]rune(printable)[:maxLoggedValueLength])
	}
	return printable
}

// SanitizeForLog makes client-supplied text safe to put in a log line: it is
// reduced to printable text and quoted, so it cannot imitate surrounding log
// structure.
func SanitizeForLog(value string) string {
	return fmt.Sprintf("%q", PrintableText(value))
}
