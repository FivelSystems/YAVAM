package remoteaccess

import (
	"errors"
	"slices"
	"time"

	"yavam/pkg/services/config"
)

const (
	maxSettledNames    = 50
	quietTime          = time.Hour
	ignoresBeforeQuiet = 2
)

var (
	errNameListed = errors.New("name is already allowed")
	errOwnName    = errors.New("name is the computer's own")
)

// Names are what devices call this computer.
type Names struct {
	// Allowed work besides the computer's own name and its addresses.
	Allowed []string `json:"allowed"`
	// Refused are the last ones used in vain, newest first.
	Refused []string `json:"refused"`
	// Waiting are the refused ones the user still has to be asked about.
	Waiting []string `json:"waiting"`
}

func (s *Service) names(cfg *config.Config) Names {
	isAllowed := func(name string) bool { return slices.Contains(cfg.ServerAllowedHosts, name) }
	isSettled := func(name string) bool { return slices.Contains(cfg.ServerSettledHosts, name) }
	refused := slices.DeleteFunc(s.server.RefusedNames(), isAllowed)
	waiting := []string{}
	if !s.isQuiet() {
		waiting = slices.DeleteFunc(append(waiting, refused...), isSettled)
	}
	return Names{Allowed: append([]string{}, cfg.ServerAllowedHosts...), Refused: refused, Waiting: waiting}
}

// isQuiet keeps strangers from asking again and again with ever new names.
func (s *Service) isQuiet() bool {
	s.ignoredMu.Lock()
	defer s.ignoredMu.Unlock()
	s.ignoredAt = slices.DeleteFunc(s.ignoredAt, func(at time.Time) bool { return s.now().Sub(at) >= quietTime })
	return len(s.ignoredAt) >= ignoresBeforeQuiet
}

// AllowName lets devices reach the server by a name besides the computer's own.
// It applies to the next request, without a restart.
func (s *Service) AllowName(input string) error {
	name, err := config.ParseHostName(input)
	switch {
	case err != nil:
		return Describe(err)
	case s.server.IsOwnName(name):
		return Describe(errOwnName)
	case slices.Contains(s.settings.GetConfig().ServerAllowedHosts, name):
		return Describe(errNameListed)
	}
	err = s.settings.UpdateConfig(func(cfg *config.Config) {
		cfg.ServerAllowedHosts = append(slices.Clone(cfg.ServerAllowedHosts), name)
	})
	if err == nil {
		s.server.DropRefusedName(name)
	}
	return err
}

// ForgetName stops answering to a name that AllowName added, without asking
// about it when a device uses it again.
func (s *Service) ForgetName(name string) error {
	return s.settings.UpdateConfig(func(cfg *config.Config) {
		cfg.ServerAllowedHosts = slices.DeleteFunc(slices.Clone(cfg.ServerAllowedHosts), func(known string) bool { return known == name })
		settle(cfg, []string{name})
	})
}

// SettleNames remembers that the user has seen these refused names. Ignoring
// them twice within an hour also stops questions about others for a while.
func (s *Service) SettleNames(names []string, isIgnored bool) error {
	refused := s.server.RefusedNames()
	seen := slices.DeleteFunc(slices.Clone(names), func(name string) bool { return !slices.Contains(refused, name) })
	if len(seen) == 0 {
		return nil
	}
	if isIgnored {
		s.ignoredMu.Lock()
		s.ignoredAt = append(s.ignoredAt, s.now())
		s.ignoredMu.Unlock()
	}
	return s.settings.UpdateConfig(func(cfg *config.Config) { settle(cfg, seen) })
}

func settle(cfg *config.Config, names []string) {
	earlier := slices.DeleteFunc(slices.Clone(cfg.ServerSettledHosts), func(known string) bool { return slices.Contains(names, known) })
	settled := append(slices.Clone(names), earlier...)
	cfg.ServerSettledHosts = settled[:min(len(settled), maxSettledNames)]
}
