package config

import (
	"errors"
	"fmt"
	"net"
	"net/url"
	"slices"
	"strings"
)

const (
	maxHostNameLength  = 253
	hostNameCharacters = "abcdefghijklmnopqrstuvwxyz0123456789-_"
)

var (
	// ErrInvalidHostName rejects anything that is not the name of a computer.
	ErrInvalidHostName = errors.New("not the name of a computer")
	// ErrAddressNotName rejects an IP address, which the server accepts anyway.
	ErrAddressNotName = fmt.Errorf("%w: it is an address", ErrInvalidHostName)
)

// ParseHostName reduces what a person typed or pasted, such as
// "http://Home:18888/", to the bare name "home". IP addresses are refused,
// because the server accepts those without an entry.
func ParseHostName(input string) (string, error) {
	input = strings.ToLower(strings.TrimSpace(input))
	if !strings.Contains(input, "://") {
		input = "http://" + input
	}
	address, err := url.Parse(input)
	if err != nil || address.User != nil {
		return "", ErrInvalidHostName
	}
	name := strings.TrimSuffix(address.Hostname(), ".")
	if net.ParseIP(name) != nil {
		return "", ErrAddressNotName
	}
	if len(name) > maxHostNameLength {
		return "", ErrInvalidHostName
	}
	if slices.ContainsFunc(strings.Split(name, "."), isInvalidLabel) {
		return "", ErrInvalidHostName
	}
	return name, nil
}

func isInvalidLabel(label string) bool {
	return label == "" || strings.Trim(label, hostNameCharacters) != ""
}

// normaliseAllowedHosts lowercases, trims and de-duplicates the extra Host
// names the server accepts, dropping blanks, so every comparison against the
// list is a plain string match. Entries are bare names without a port.
func normaliseAllowedHosts(hosts []string) []string {
	if len(hosts) == 0 {
		return nil
	}
	seen := make(map[string]bool, len(hosts))
	normalised := make([]string, 0, len(hosts))
	for _, host := range hosts {
		host = strings.TrimSuffix(strings.ToLower(strings.TrimSpace(host)), ".")
		if host == "" || seen[host] {
			continue
		}
		seen[host] = true
		normalised = append(normalised, host)
	}
	if len(normalised) == 0 {
		return nil
	}
	return normalised
}
