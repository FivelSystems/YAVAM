package server

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"log"
	"net"
	"net/http"
	"path/filepath"
	"sync"
	"time"
	"yavam/pkg/manager"
	"yavam/pkg/services/activity"
	"yavam/pkg/services/auth"
	"yavam/pkg/services/library"
	"yavam/pkg/updater"
	"yavam/pkg/utils"
)

type Server struct {
	ctx       context.Context
	httpSrv   *http.Server
	running   bool
	mu        sync.Mutex
	logMutex  sync.Mutex
	manager   *manager.Manager
	auth      auth.AuthService // Injected Auth Service
	assets    fs.FS            // Embedded frontend assets
	version   string           // App Version
	onRestore func()

	Activity *activity.Journal // what other devices did; optional

	// SSE Clients
	clients   map[chan string]*auth.User // who is behind each open event stream
	behind    map[chan string]bool       // streams that lost an event
	clientsMu sync.Mutex

	// Scan Management
	scanMu     sync.Mutex
	scanCancel context.CancelFunc
	scanOwner  string // the session whose scan runs

	scanWg sync.WaitGroup

	opened  openedLibraries
	unlocks unlockThrottles
	bundles bundleTickets

	tickets                *eventTicketStore
	ticketsInit            sync.Once
	sessionRecheckInterval time.Duration

	logObserver func(message string) // tests capture log lines here
	boundAddr   string               // actual listener address, set by Start

	remoteLoginThrottle   *LoginThrottle
	loopbackLoginThrottle *LoginThrottle

	shutdownGracePeriod time.Duration // zero selects defaultShutdownGracePeriod
	readHeaderTimeout   time.Duration // zero selects defaultReadHeaderTimeout
	idleTimeout         time.Duration // zero selects defaultIdleTimeout
	jsonBodyReadTimeout time.Duration // zero selects defaultJSONBodyReadTimeout

	machineNames   map[string]bool // hostnames this machine answers to, see machineHostNames
	refusalNotices *refusalNotices
	refusedNames   refusedNames
}

const (
	defaultShutdownGracePeriod = time.Second

	// defaultReadHeaderTimeout and defaultIdleTimeout bound connections that
	// never finish a request or sit unused. There is deliberately no overall
	// read or write timeout: event streams, multi-gigabyte uploads and large
	// downloads legitimately keep a connection busy for a long time.
	defaultReadHeaderTimeout = 10 * time.Second
	defaultIdleTimeout       = 2 * time.Minute
	maxRequestHeaderBytes    = 64 << 10
)

func NewServer(ctx context.Context, m *manager.Manager, authService auth.AuthService, assets fs.FS, version string, onRestore func()) *Server {
	return &Server{
		ctx:       ctx,
		manager:   m,
		auth:      authService,
		onRestore: onRestore,
		assets:    assets,
		version:   version,
		clients:   make(map[chan string]*auth.User),
		behind:    make(map[chan string]bool),
		tickets:   newEventTicketStore(time.Now),

		machineNames:   machineHostNames(),
		refusalNotices: newRefusalNotices(time.Now, refusalNoticeInterval, refusalNoticeMaxTracked),

		remoteLoginThrottle:   NewLoginThrottle(time.Now, loginThrottleBaseDelay, loginThrottleMaxDelay),
		loopbackLoginThrottle: NewLoginThrottle(time.Now, loginThrottleBaseDelay, loginThrottleMaxDelay),
	}
}

func (s *Server) UpdateLibraries(libraries []string) {
	s.log(fmt.Sprintf("Syncing allowed libraries: %d paths", len(libraries)))
}

func (s *Server) GetLibraries() []string {
	return s.manager.GetLibraries()
}

func (s *Server) log(message string) {
	s.logMutex.Lock()
	defer s.logMutex.Unlock()
	if s.logObserver != nil {
		s.logObserver(message)
	}
	log.Printf("[Server] %s", message)
}

func (s *Server) IsRunning() bool {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.running
}

func (s *Server) writeError(w http.ResponseWriter, message string, code int) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(code)
	json.NewEncoder(w).Encode(map[string]interface{}{
		"success": false,
		"message": message,
	})
}

// writeManagerError reports a manager failure, mapping a rejected path to 403.
func (s *Server) writeManagerError(w http.ResponseWriter, err error) {
	if errors.Is(err, manager.ErrPathNotAllowed) {
		s.writeError(w, "Security violation: path not allowed", http.StatusForbidden)
		return
	}
	if errors.Is(err, library.ErrCounterpartExists) {
		s.writeError(w, library.ErrCounterpartExists.Error(), http.StatusConflict)
		return
	}
	s.writeError(w, err.Error(), http.StatusInternalServerError)
}

// corsMiddleware applies the same-origin CORS policy to every route, including
// the event stream. Preflights from other origins are rejected.
func (s *Server) corsMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		originAccepted := applyCORSHeaders(w, r)

		if r.Method == http.MethodOptions {
			if r.Header.Get(headerOrigin) != "" && !originAccepted {
				w.WriteHeader(http.StatusForbidden)
				return
			}
			w.WriteHeader(http.StatusOK)
			return
		}

		next.ServeHTTP(w, r)
	})
}

// Start listens on bindHost:port. bindHost is the already-resolved host (see
// config.ResolveBindHost), for example "0.0.0.0" for all interfaces.
func (s *Server) Start(bindHost, port string, libraries []string) error {
	s.mu.Lock()
	defer s.mu.Unlock()

	if s.running {
		return fmt.Errorf("server is already running")
	}

	mux := http.NewServeMux()

	// SSE Endpoint (Secured)
	mux.Handle("/api/events/ticket", s.NonSlidingAuthMiddleware(http.HandlerFunc(s.handleEventTicket)))

	mux.Handle("/api/events", s.eventsAuthMiddleware(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		sessionToken, _ := r.Context().Value(sessionTokenContextKey{}).(string)
		w.Header().Set("Content-Type", "text/event-stream")
		w.Header().Set("Cache-Control", "no-cache")
		w.Header().Set("Connection", "keep-alive")

		user, err := s.auth.CheckToken(sessionToken)
		if err != nil {
			s.writeError(w, "Invalid or Expired Token", http.StatusUnauthorized)
			return
		}
		clientChan := make(chan string, eventBufferSize)
		s.clientsMu.Lock()
		s.clients[clientChan] = user
		s.clientsMu.Unlock()

		defer func() {
			s.clientsMu.Lock()
			delete(s.clients, clientChan)
			delete(s.behind, clientChan)
			s.clientsMu.Unlock()
			close(clientChan)
		}()

		// Clients wait for the stream to open before scanning. Sent only after
		// registration, so an open stream never misses an event.
		fmt.Fprint(w, ": connected\n\n")
		if flusher, ok := w.(http.Flusher); ok {
			flusher.Flush()
		}

		notify := r.Context().Done()
		ticker := time.NewTicker(15 * time.Second)
		defer ticker.Stop()
		sessionRecheck := time.NewTicker(s.recheckInterval())
		defer sessionRecheck.Stop()

		for {
			select {
			case <-notify:
				return
			case <-sessionRecheck.C:
				if !s.sessionIsValid(sessionToken) {
					return
				}
			case msg := <-clientChan:
				fmt.Fprint(w, msg)
				if s.hasCaughtUp(clientChan) {
					fmt.Fprint(w, missedEventsMessage)
				}
				if flusher, ok := w.(http.Flusher); ok {
					flusher.Flush()
				}
			case <-ticker.C:
				// Send a comment to keep the connection alive
				fmt.Fprint(w, ": keep-alive\n\n")
				if flusher, ok := w.(http.Flusher); ok {
					flusher.Flush()
				}
			}
		}
	})))

	// Scan Cancel Endpoint
	mux.Handle("/api/scan/cancel", s.AuthMiddleware(http.HandlerFunc(s.handleScanCancel)))

	// Rate Limiter for Login: 5 attempts per minute
	loginLimiter := NewRateLimiter(5, 1*time.Minute)

	// Auth: Challenge Endpoint
	mux.HandleFunc("/api/auth/challenge", s.requireJSONContentType(loginLimiter.Middleware(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != "POST" {
			s.writeError(w, "Method not allowed", http.StatusMethodNotAllowed)
			return
		}
		var req struct {
			Username string `json:"username"`
		}
		if !s.decodeJSONBody(w, r, &req) {
			return
		}

		if s.auth == nil {
			s.writeError(w, "Auth service not initialized", 500)
			return
		}

		nonce, err := s.auth.InitiateLogin(req.Username)
		if err != nil {
			// Don't leak user existence? Actually for simple auth it's fine.
			// Ideally return generic error or 401.
			s.writeError(w, "Authentication failed", 401)
			return
		}

		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": true,
			"nonce":   nonce,
		})
	})))

	// Auth: Login Endpoint (Simple Password)
	mux.HandleFunc("/api/auth/login", s.requireJSONContentType(loginLimiter.Middleware(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != "POST" {
			s.writeError(w, "Method not allowed", http.StatusMethodNotAllowed)
			return
		}
		if s.auth == nil {
			s.writeError(w, "Auth service not initialized", 500)
			return
		}
		if s.rejectPasswordLogin(w, r) {
			return
		}

		var req struct {
			Username   string `json:"username"`
			Password   string `json:"password"`
			DeviceName string `json:"deviceName"`
			DeviceID   string `json:"deviceId"`
		}
		if !s.decodeJSONBody(w, r, &req) {
			return
		}

		// Charged only once the request is a well-formed JSON login, so a
		// blind cross-site POST cannot advance the lockout.
		throttle := s.throttleFor(r)
		if admitted, retryAfter := throttle.Admit(); !admitted {
			s.writeThrottled(w, retryAfter)
			return
		}

		token, err := s.auth.Login(req.Username, req.Password, req.DeviceName, req.DeviceID)
		if err != nil {
			s.log("Login failed")
			s.recordDevice(r, activity.WrongPassword, req.DeviceName)
			// Generic error for security
			s.writeError(w, "Invalid credentials", 401)
			return
		}
		throttle.Succeeded()
		s.recordDevice(r, activity.SignedIn, req.DeviceName)

		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": true,
			"token":   token,
		})
	})))

	// Auth: one-time pairing code redemption (unauthenticated, shares the login limiter)
	mux.HandleFunc("/api/auth/pair", s.requireJSONContentType(loginLimiter.Middleware(s.handleAuthPair)))

	// Auth: pre-login capability status (unauthenticated, booleans only)
	mux.HandleFunc("/api/auth/status", s.handleAuthStatus)

	// Auth: List Sessions
	mux.Handle("/api/auth/sessions", s.AuthMiddleware(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if !s.requireAuthService(w) {
			return
		}
		sessions, err := s.auth.ListSessions()
		if err != nil {
			s.writeError(w, err.Error(), 500)
			return
		}

		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(sessions)
	})))

	// Library Counts Endpoint
	mux.Handle("/api/library/summaries", s.AuthMiddleware(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != "POST" {
			s.writeError(w, "Method not allowed", http.StatusMethodNotAllowed)
			return
		}

		var req struct {
			Libraries []string `json:"libraries"`
		}
		if !s.decodeJSONBody(w, r, &req) {
			return
		}

		libraries := make([]string, 0, len(req.Libraries))
		for _, path := range req.Libraries {
			refusal := s.refusalAt(userOf(r), path, viewPackages)
			if refusal == nil {
				libraries = append(libraries, path)
			} else if refusal.code != codeLibraryLocked {
				s.writeRefusal(w, refusal)
				return
			}
		}

		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(s.manager.SummarizeLibraries(libraries))
	})))

	// Verify Endpoint
	mux.Handle("/api/auth/verify", s.AuthMiddleware(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0")
		w.Header().Set("Pragma", "no-cache")
		w.WriteHeader(http.StatusOK)
		json.NewEncoder(w).Encode(map[string]bool{"success": true})
	})))

	// Auth: Revoke Session
	mux.Handle("/api/auth/revoke", s.AuthMiddleware(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != "POST" {
			s.writeError(w, "Method not allowed", http.StatusMethodNotAllowed)
			return
		}
		var req struct {
			ID string `json:"id"`
		}
		if !s.decodeJSONBody(w, r, &req) {
			return
		}

		if !s.requireAuthService(w) {
			return
		}
		if err := s.auth.RevokeSession(req.ID); err != nil {
			s.writeError(w, err.Error(), 500)
			return
		}

		// Broadcast revoked event to force clients to logout immediately
		s.SessionEnded(req.ID)
		s.Broadcast("auth:revoked", map[string]string{"id": req.ID})

		json.NewEncoder(w).Encode(map[string]bool{"success": true})
	})))

	mux.Handle("/api/packages", s.AuthMiddleware(http.HandlerFunc(s.handleScan)))
	mux.Handle("/api/library/packages", s.AuthMiddleware(http.HandlerFunc(s.handleLibraryPackages)))
	mux.Handle("/api/actions/plan", s.AuthMiddleware(http.HandlerFunc(s.handleActionPlan)))
	mux.Handle("/api/actions/start", s.AuthMiddleware(http.HandlerFunc(s.handleActionStart)))
	mux.Handle("/api/actions/download", s.AuthMiddleware(http.HandlerFunc(s.handleActionDownload)))
	mux.HandleFunc("/api/bundle", s.handleBundle)
	mux.Handle("/api/jobs", s.AuthMiddleware(http.HandlerFunc(s.handleJobs)))
	mux.Handle("/api/online/status", s.AuthMiddleware(http.HandlerFunc(s.handleOnlineStatus)))
	mux.Handle("/api/online/browse", s.AuthMiddleware(questionHandler(s, s.manager.BrowseOnline)))
	mux.Handle("/api/online/count", s.AuthMiddleware(s.handleOnlineCount()))
	mux.Handle("/api/online/detail", s.AuthMiddleware(s.handleOnlineDetail()))
	mux.Handle("/api/online/missing", s.AuthMiddleware(s.handleFindMissing()))
	mux.Handle("/api/online/free-again", s.AuthMiddleware(s.handleFindFreeAgain()))
	mux.Handle("/api/packages/usage", s.AuthMiddleware(s.handleUsage()))
	mux.Handle("/api/packages/locate", s.AuthMiddleware(s.handleLocateDependencies()))
	mux.Handle("/api/packages/taken-down", s.AuthMiddleware(s.handleTakenDown()))
	mux.Handle("/api/own-files/using", s.AuthMiddleware(s.handleFindOwnFilesUsing()))
	mux.Handle("/api/cleanup/find", s.AuthMiddleware(http.HandlerFunc(s.handleFindCleanup)))
	mux.Handle("/api/library/unlock", s.AuthMiddleware(http.HandlerFunc(s.handleLibraryUnlock)))

	// Disk Space Endpoint
	mux.Handle("/api/disk-space", s.AuthMiddleware(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-cache, no-store, must-revalidate")
		w.Header().Set("Pragma", "no-cache")
		w.Header().Set("Expires", "0")
		targetPath := r.URL.Query().Get("path")

		if targetPath == "" {
			s.writeError(w, "No library path selected", 400)
			return
		}
		if !s.permits(w, r, viewPackages, targetPath) {
			return
		}

		info, err := s.manager.GetDiskSpace(targetPath)
		if err != nil {
			s.writeError(w, err.Error(), 500)
			return
		}

		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(info)
	})))

	// Thumbnail Endpoint
	mux.Handle("/api/thumbnail", s.AuthMiddleware(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		filePath := r.URL.Query().Get("filePath")
		if filePath == "" {
			http.NotFound(w, r)
			return
		}

		if !s.permits(w, r, viewPackages, filePath) {
			return
		}

		thumbData, err := s.manager.GetThumbnail(filePath)
		if err != nil {
			http.NotFound(w, r)
			return
		}

		w.Header().Set("Content-Type", "image/jpeg")
		w.Header().Set("Cache-Control", "private, max-age=86400")
		w.Write(thumbData)
	})))

	// Contents Endpoint (for Web Mode)
	mux.Handle("/api/contents", s.AuthMiddleware(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != "POST" {
			s.writeError(w, "Method not allowed", http.StatusMethodNotAllowed)
			return
		}
		var req struct {
			FilePath string `json:"filePath"`
		}
		if !s.decodeJSONBody(w, r, &req) {
			return
		}

		if !s.permits(w, r, viewPackages, req.FilePath) {
			return
		}

		contents, err := s.manager.GetPackageContents(req.FilePath)
		if err != nil {
			s.writeError(w, err.Error(), 500)
			return
		}

		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(contents)
	})))

	// Config Endpoint
	mux.Handle("/api/config", s.AuthMiddleware(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet {
			s.writeError(w, "Method not allowed", http.StatusMethodNotAllowed)
			return
		}
		libraries := s.librariesFor(userOf(r))
		paths := make([]string, 0, len(libraries))
		for _, library := range libraries {
			paths = append(paths, library.Path)
		}
		cfg := s.manager.GetConfig()
		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(map[string]interface{}{
			"webMode":         true,
			"libraries":       paths,
			"librarySettings": libraries,
			"version":         s.version,
			"publicAccess":    cfg.PublicAccess,
			"setupDone":       cfg.SetupDone,
		})
	})))

	// Version Check Endpoint
	mux.Handle("/api/version/check", s.AuthMiddleware(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		info, err := updater.GetLatestVersion(s.version, s.manager.GetConfig().UpdateChannel)
		if err != nil {
			s.writeError(w, err.Error(), 500)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(info)
	})))

	// Upload Endpoint
	mux.Handle("/api/upload", s.AuthMiddleware(http.HandlerFunc(s.handleUpload)))

	// Toggle Endpoint
	mux.Handle("/api/toggle", s.AuthMiddleware(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != "POST" {
			s.writeError(w, "Method not allowed", http.StatusMethodNotAllowed)
			return
		}
		var req struct {
			FilePath    string `json:"filePath"`
			Enable      bool   `json:"enable"`
			Merge       bool   `json:"merge"`
			LibraryPath string `json:"libraryPath"`
		}
		if !s.decodeJSONBody(w, r, &req) {
			return
		}

		targetLib := req.LibraryPath
		if targetLib == "" {
			s.writeError(w, "Library path is required", 400)
			return
		}

		if !s.permits(w, r, changePackages, req.FilePath) {
			return
		}

		newPath, err := s.manager.TogglePackage(nil, req.FilePath, req.Enable, targetLib, req.Merge)
		if err != nil {
			s.log(fmt.Sprintf("Error toggling package: %s", utils.SanitizeForLog(err.Error())))
			s.writeManagerError(w, err)
			return
		}

		change := activity.Disabled
		if req.Enable {
			change = activity.Enabled
		}
		s.recordPackage(r, change, req.FilePath)

		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": true,
			"newPath": newPath,
		})
	})))

	// Package Rating Endpoint
	mux.Handle("/api/package-rating", s.AuthMiddleware(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != "POST" {
			s.writeError(w, "Method not allowed", http.StatusMethodNotAllowed)
			return
		}
		var req struct {
			Family string `json:"family"`
			Rating int    `json:"rating"`
		}
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			s.writeError(w, err.Error(), 400)
			return
		}
		if req.Family == "" {
			s.writeError(w, "Family is required", 400)
			return
		}
		if req.Rating < 0 || req.Rating > 5 {
			s.writeError(w, "Rating must be between 0 and 5", 400)
			return
		}

		if err := s.manager.SetPackageRating(req.Family, req.Rating); err != nil {
			s.log(fmt.Sprintf("Error setting package rating: %v", err))
			s.writeError(w, err.Error(), 500)
			return
		}

		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": true,
		})
	})))

	// Package Favorite Endpoint
	mux.Handle("/api/package-favorite", s.AuthMiddleware(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != "POST" {
			s.writeError(w, "Method not allowed", http.StatusMethodNotAllowed)
			return
		}
		var req struct {
			Family   string `json:"family"`
			Favorite bool   `json:"favorite"`
		}
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			s.writeError(w, err.Error(), 400)
			return
		}
		if req.Family == "" {
			s.writeError(w, "Family is required", 400)
			return
		}

		if err := s.manager.SetPackageFavorite(req.Family, req.Favorite); err != nil {
			s.log(fmt.Sprintf("Error setting package favorite: %v", err))
			s.writeError(w, err.Error(), 500)
			return
		}

		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": true,
		})
	})))

	// Delete Endpoint
	mux.Handle("/api/delete", s.AuthMiddleware(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != "POST" {
			s.writeError(w, "Method not allowed", http.StatusMethodNotAllowed)
			return
		}
		var req struct {
			FilePath    string `json:"filePath"`
			LibraryPath string `json:"libraryPath"`
		}
		if !s.decodeJSONBody(w, r, &req) {
			return
		}

		targetLib := req.LibraryPath
		if targetLib == "" {
			s.writeError(w, "Library path is required", 400)
			return
		}

		if !s.permits(w, r, changePackages, targetLib, req.FilePath) {
			return
		}

		s.writeDeleteResult(w, r, req.FilePath, s.manager.DeleteToTrash(req.FilePath))
	})))

	// Install Endpoint (Copy/Move to Library)
	mux.Handle("/api/install", s.AuthMiddleware(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != "POST" {
			s.writeError(w, "Method not allowed", http.StatusMethodNotAllowed)
			return
		}
		var req struct {
			FilePaths []string `json:"filePaths"`
			DestLib   string   `json:"destLib"`
			Overwrite bool     `json:"overwrite"`
		}
		if !s.decodeJSONBody(w, r, &req) {
			return
		}

		destPath := req.DestLib
		if destPath == "" {
			s.writeError(w, "Destination path is required", 400)
			return
		}

		if !s.permits(w, r, changePackages, destPath) || !s.permits(w, r, downloadPackages, req.FilePaths...) || !s.acceptsPackages(w, destPath) {
			return
		}

		collisions, err := s.manager.CopyPackagesToLibrary(req.FilePaths, destPath, req.Overwrite, func(current, total int, filename string, status string) {
			s.SendToSession(sessionID(userOf(r)), "install-progress", map[string]interface{}{
				"current":  current,
				"total":    total,
				"filename": filename,
				"status":   status,
			})
		})
		if err != nil {
			s.log(fmt.Sprintf("Error installing packages: %s", utils.SanitizeForLog(err.Error())))
			s.writeManagerError(w, err)
			return
		}

		if len(collisions) > 0 {
			s.log(fmt.Sprintf("Install collisions detected: %d files", len(collisions)))
		} else {
			s.log(fmt.Sprintf("Installed %d packages to %s", len(req.FilePaths), utils.SanitizeForLog(filepath.Base(destPath))))
		}

		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success":    true,
			"collisions": collisions,
		})
	})))

	// Collision Check Endpoint
	mux.Handle("/api/scan/collisions", s.AuthMiddleware(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != "POST" {
			s.writeError(w, "Method not allowed", http.StatusMethodNotAllowed)
			return
		}
		var req struct {
			Files []string `json:"files"`
			Path  string   `json:"path"`
		}
		if !s.decodeJSONBody(w, r, &req) {
			return
		}

		targetPath := req.Path
		if targetPath == "" {
			s.writeError(w, "Target path is required", 400)
			return
		}

		if !s.permits(w, r, viewPackages, targetPath) {
			return
		}

		collisions, err := s.manager.CheckCollisions(req.Files, targetPath)
		if err != nil {
			s.writeError(w, err.Error(), 500)
			return
		}

		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success":    true,
			"collisions": collisions,
		})
	})))

	// Restore Endpoint
	mux.Handle("/api/restore", s.AuthMiddleware(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != "POST" {
			s.writeError(w, "Method not allowed", http.StatusMethodNotAllowed)
			return
		}

		s.log("Client requested window restore.")
		if s.onRestore != nil {
			s.onRestore()
		}

		w.WriteHeader(http.StatusOK)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": true,
		})
	})))

	// Serve Frontend (Dist)
	// Use embedded assets
	distFs := http.FileServer(http.FS(s.assets))

	// Custom File Serving Logic
	mux.Handle("/files/", s.AuthMiddleware(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		targetFile := r.URL.Query().Get("path")
		if targetFile == "" {
			http.NotFound(w, r)
			return
		}

		if !s.permits(w, r, downloadPackages, targetFile) {
			return
		}
		if _, isPackage := utils.PackageIdentity(filepath.Base(targetFile)); !isPackage {
			s.writeError(w, messageLibraryDenied, http.StatusForbidden)
			return
		}

		w.Header().Set("Content-Disposition", fmt.Sprintf("attachment; filename=\"%s\"", filepath.Base(targetFile)))
		w.Header().Set("Content-Type", "application/octet-stream")
		http.ServeFile(w, r, targetFile)
	})))

	mux.Handle("/", distFs)

	s.httpSrv = &http.Server{
		Addr:    net.JoinHostPort(bindHost, port),
		Handler: s.hostGuardMiddleware(s.corsMiddleware(mux)),

		ReadHeaderTimeout: durationOrDefault(s.readHeaderTimeout, defaultReadHeaderTimeout),
		IdleTimeout:       durationOrDefault(s.idleTimeout, defaultIdleTimeout),
		MaxHeaderBytes:    maxRequestHeaderBytes,
	}

	listener, err := net.Listen("tcp", s.httpSrv.Addr)
	if err != nil {
		s.log(fmt.Sprintf("Error starting listener: %v", err))
		return err
	}

	s.running = true
	s.boundAddr = listener.Addr().String()

	s.log(fmt.Sprintf("Starting server on %s...", s.boundAddr))
	s.log(fmt.Sprintf("Serving %d libraries.", len(libraries)))
	s.log("Web interface available at root URL.")

	go func() {
		if err := s.httpSrv.Serve(listener); err != nil && err != http.ErrServerClosed {
			s.log(fmt.Sprintf("Server error: %v", err))
			s.mu.Lock()
			s.running = false
			s.mu.Unlock()
		}
	}()

	s.log(fmt.Sprintf("Server active at http://%s:%s", s.GetOutboundIP(), port))
	return nil
}

func durationOrDefault(configured, fallback time.Duration) time.Duration {
	if configured <= 0 {
		return fallback
	}
	return configured
}

func (s *Server) Stop() error {
	s.mu.Lock()
	defer s.mu.Unlock()

	if !s.running || s.httpSrv == nil {
		return nil
	}

	s.log("Stopping server...")
	grace := s.shutdownGracePeriod
	if grace <= 0 {
		grace = defaultShutdownGracePeriod
	}
	ctx, cancel := context.WithTimeout(context.Background(), grace)
	defer cancel()

	err := s.httpSrv.Shutdown(ctx)
	if err != nil {
		// Streams that outlive the grace period would otherwise keep being
		// served on an address the caller believes is closed.
		s.log(fmt.Sprintf("Graceful shutdown timed out, closing remaining connections: %v", err))
		err = s.httpSrv.Close()
	}

	s.running = false
	s.log("Server stopped.")
	return err
}

func (s *Server) GetOutboundIP() string {
	conn, err := net.Dial("udp", "8.8.8.8:80")
	if err != nil {
		return "127.0.0.1"
	}
	defer conn.Close()

	localAddr := conn.LocalAddr().(*net.UDPAddr)

	return localAddr.IP.String()
}
