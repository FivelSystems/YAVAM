# Security Audit Report: YAVAM
**Date:** 2026-01-11
**Auditor:** Antigravity (AI)
**Target:** Local Codebase (v1.2.x)

## 🚨 Critical Vulnerabilities (High Priority)

### 1. OS Command Injection (Generic)
**Severity:** **CRITICAL** (CVSS 9.8)
**CWE:** [CWE-78: Improper Neutralization of Special Elements used in an OS Command](https://cwe.mitre.org/data/definitions/78.html)

**Description:**
The application constructs operating system commands using external input (filenames, paths) without sufficient neutralization. Specifically, the use of `exec.Command("cmd", "/C", ...)` and PowerShell invocation allows an attacker (or a malicious filename) to execute arbitrary commands on the host system.

**Vulnerable Code Locations:**
-   `pkg/manager/manager.go`: `DeleteToTrash` function uses PowerShell.
-   `pkg/manager/manager.go`: `OpenFolder` uses `explorer.exe`.
-   `app.go`: `RestartApp` uses `cmd /C start`.

**Exploit Scenario:**
An attacker provides a file named `test.var; calc.exe`. When the application attempts to "Delete" this file, the command becomes `powershell -Command Remove-Item "test.var; calc.exe"`. PowerShell may interpret the semicolon and execute `calc.exe`.

**Remediation:**
**NEVER** use `cmd /C` or `powershell` to perform file operations that the Go standard library can handle.
-   **Replace** `DeleteToTrash` with native Win32 API calls (`shell32.dll` -> `SHFileOperation`) using `golang.org/x/sys/windows`.
-   **Replace** `OpenFolder` with `exec.Command("explorer", path)`. Note that `explorer` is generally safe *if* the path is the *only* argument, but validation is still recommended.
-   **Replace** `RestartApp` with a direct binary execution, avoiding `cmd`.

### 2. Path Traversal (Arbitrary File Access)
**Severity:** **HIGH** (CVSS 7.5)
**CWE:** [CWE-22: Improper Limitation of a Path to a Restricted Directory ('Path Traversal')](https://cwe.mitre.org/data/definitions/22.html)

**Description:**
The application serves files via a custom HTTP handler in `pkg/server/server.go`. While it attempts to use `filepath.Clean` and `strings.HasPrefix` to validate that a file belongs to a library, subtle implementation details (like case sensitivity mismatches on Windows, or "cleaning" logic flaws) can often be bypassed.

**Vulnerable Code Locations:**
-   `pkg/server/server.go`: `/files/` handler.
-   `pkg/server/server.go`: `/api/upload` endpoint.

**Exploit Scenario:**
An attacker requests `/files/..\..\Windows\System32\drivers\etc\hosts`. If the cleaning logic isn't perfect, the server might serve system files.

**Remediation:**
1.  **Canonicalize Paths:** Always resolve the *absolute* path of both the Request and the Root Directory using `filepath.EvalSymlinks`.
2.  **Strict Prefix Check:** Ensure `Clean(RequestPath)` strictly starts with `Clean(RootPath) + Separator`.
3.  **Use `http.Dir` wrapper:** Go's `http.Dir` has some built-in protections, but manual verification is safer for multi-root setups.

### 3. Unprotected Local Server (Local Network Exposure) -> **RESOLVED**
**Description:**
The internal web server previously bound to all interfaces without authentication.

**Remediation Applied:**
1.  **Bind to Loopback:** Server now binds strictly to `127.0.0.1` by default.
2.  **Auth Service:** Added `AuthMiddleware` requiring a Bearer token or query parameter.
3.  **Challenge-Response Protocol:** Implemented secure authentication where the password is **never** sent over the network (not even to localhost). The client sends a cryptographic proof (`SHA256(SHA256(Pass) + Nonce)`).
4.  **Strict Path Validation:** Implemented strictly validated file serving logic.

---

## 🔍 Recommended Auditing Tools
To further harden the codebase, execute these standard industry tools:

1.  **Govulncheck:** Google's vulnerability scanner for Go.
    ```bash
    go install golang.org/x/vuln/cmd/govulncheck@latest
    govulncheck ./...
    ```
2.  **Gosec:** Golang Security Checker (Static Analysis).
    ```bash
    go install github.com/securego/gosec/v2/cmd/gosec@latest
    gosec ./...
    ```
    *Expect `gosec` to scream about `G204` (Command Execution).*

---

## 🛡️ "Safety First" Roadmap
1.  **Immediate:** Fix Command Injection in `manager.go`.
2.  **Immediate:** Bind Server to `localhost`.
3.  **Short-term:** Implement `Bearer` token auth for the API.
4.  **Long-term:** Rewrite the file serving logic to use a hardened "FileSystem Sandbox" interface.

### 4. Admin Password Management Audit -> **PASSED**
**Description:**
The application now supports dynamic administrator password updates. A security audit was performed to ensure this feature does not introduce remote takeover vulnerabilities.

**Findings:**
1.  **Isolation:** The `UpdatePassword` function is strictly bound to the Wails Application struct. It is **NOT** exposed via the HTTP API (`pkg/server/server.go`).
2.  **Attack Surface:**
    -   **Remote Attacker (HTTP):** Impossible. No route exists to trigger this function.
    -   **Local User (Desktop):** Can change password via Settings. This is intended behavior.
    -   **XSS (Desktop):** If an attacker can achieve Cross-Site Scripting within the Electron/Wails context, they can call `window.go.main.App.UpdatePassword`. *Mitigation:* The application acts as a Manager for local files, so XSS would already be catastrophic (RCE via `OpenFolder` etc.). The risk profile is unchanged.
3.  **Verification:** Manual code review of `pkg/server/server.go` confirms zero references to `SetPassword` or `UpdatePassword`.

### 5. Brute Force Mitigation -> **RESOLVED**
**Description:**
To prevent attackers from guessing passwords or valid nonces, we implemented strict rate limiting on authentication endpoints.

**Mechanism:**
-   **Limit:** 5 requests per minute per IP address.
-   **Scope:** Applied to `/api/auth/challenge` and `/api/auth/login`.
-   **Implementation:** Memory-based sliding window rate limiter (`pkg/server/ratelimit.go`).
### 6. Parser Refinement & Supply Chain Audit (Jan 14 2026) -> **PASSED**
**Description:**
Audited the new "Release Workflow" and "Thumbnail Parser" logic for vulnerabilities regarding secrets leakage and Denial of Service.

**Findings:**
1.  **Release Workflow (`release.yml`):**
    -   **Secret Usage:** `UPDATER_PRIVATE_KEY` is passed via `env` to the Go program, not as a command-line argument. **SAFE**.
    -   **Logging:** Verified `cmd/sign-update/main.go` does NOT log the key.
2.  **Parser DoS (Zip Bomb):**
    -   **Vulnerability:** `pkg/parser/parser.go` used `io.ReadAll` on untrusted zip contents (`meta.json`, `.vam`, thumbnails). A crafted zip could cause OOM crashes (DoS).
    -   **Remediation:** Implementation modified to use `io.LimitReader` (Limits: Meta=5MB, Thumbnail=20MB).
3.  **Path Traversal:**
    -   Parser logic is strictly Read-Only (Memory). No file writes occur during parsing. **SAFE**.

### 7. Library Optimization: orphaned permanent-delete endpoint removed (Nov 2026) -> **HARDENING**
**Description:**
An architecture review of the "Optimize Library" deduplication flow found a second, unrelated deletion path (`ResolveConflicts`, exposed as `/api/resolve`) that called `os.Remove` directly instead of going through the Recycle Bin, unlike every other deletion path in the app. It required an authenticated session and validated every path, so it is not treated as a reportable vulnerability — no UI called it (confirmed by exhaustive grep of the frontend), so there was no live exposure, but an authenticated client could still have invoked it directly.

**Remediation Applied:**
-   Removed `ResolveConflicts` end-to-end: `pkg/services/library/analysis.go`, `pkg/manager/manager.go`, `app.go`, the `/api/resolve` handler in `pkg/server/server.go`, the `ResolveConflictResult` model, and its dedicated tests. Regenerated Wails bindings.
-   Tracked as [#112](https://github.com/FivelSystems/YAVAM/issues/112).

### 8. Library Optimization: Recycle Bin outcome confusion and unsafe volumes (Nov 2026) -> **HARDENING**
**Description:**
`DeleteToTrash` (`pkg/fs/filesystem.go`) returned `nil` both when a file was successfully sent to the Recycle Bin and when the file no longer existed, so callers could not tell the two apart — the "Optimize Library" flow counted both as freed disk space. Separately, `SHFileOperationW` was called with `FOF_ALLOWUNDO` regardless of volume type; on network (UNC) or removable drives, Windows generally has no Recycle Bin for that volume, so the same call silently performs a permanent, unrecoverable delete.

**Remediation Applied:**
-   `DeleteToTrash` now returns distinct sentinel errors (`ErrFileNotFound`, `ErrUnsafeRecycleBinVolume`) that callers can check with `errors.Is`, instead of `nil` for both outcomes.
-   The volume type is checked (`GetDriveTypeW`) before attempting a Recycle Bin delete; network and removable volumes are refused rather than silently permanently deleted. The frontend is responsible for surfacing this to the user and offering an explicit, separate confirmation if a true permanent delete is ever wanted.
-   Tracked as [#110](https://github.com/FivelSystems/YAVAM/issues/110) and [#111](https://github.com/FivelSystems/YAVAM/issues/111).

### 9. Library Cleanup: new delete route reviewed before release (Dec 2026) -> **HARDENING**
**Description:**
The Cleanup screen deletes files because of something concluded from an earlier scan. Since Jan 2027 the backend draws these conclusions, and deleting runs as a bulk job (see 10) instead of a route of its own. A stale or wrong conclusion must not cost the last good copy of a package.

**Measures Applied:**
-   Asking for suggestions and deleting both require a signed-in device that may change the library; guests are refused.
-   The file and the one that stays instead must both come from the index of the same configured library. A client names only the file and the reason, never the one that stays.
-   The suggestion is verified on disk right before deleting (`library.VerifyCleanup`): size, regular package file, byte-for-byte equality for duplicates, a readable higher version for old versions, and an unreadable archive for corrupt files.
-   Packages that are available online are suggested only if the Hub itself hands out a file of the same name and size, and neither side marks it as paid. Those that other packages depend on are listed apart and need a reason of their own in the request, so a file listed as not needed is refused once something depends on it. Right before each file goes, the backend asks the Hub anew and compares the file with what a download would deliver (`hub.ConfirmSame`): the full size and the archive's list of contents with every checksum. Without that proof the file is kept. Dependencies and further copies that come along have to meet the same condition.
-   Files go to the Recycle Bin only, one at a time, and only the exact file named (`DeleteExactToTrash`), so overlapping requests cannot remove every copy. The drive check also follows folder links.

### 10. Library permissions and bulk jobs: reviewed before release (Jan 2027) -> **HARDENING**
**Description:**
Each library can now be hidden, locked or limited for other devices, and bulk work runs as background jobs. Both decide what a signed-in device can reach, so the checks have to be in the web server and not in the interface.

**Measures Applied:**
-   Every route that takes a path resolves it to one configured library and asks for one permission (`pkg/server/library_access.go`). A hidden library is answered like a folder that is not a library.
-   Library passwords are stored as bcrypt hashes. Wrong attempts are slowed down per library, recorded in the activity list without what was typed, and never end the session.
-   An unlocked library stays open only for that session. A new password, or locking it again, closes it everywhere.
-   Where a dependency is (`/api/packages/locate`) is answered only for libraries the device may open. Guests are refused.
-   Devices learn about scans that they did not start (`library:reading`) only for libraries they may open. The event holds a step and a percentage, no package names and no numbers of packages.
-   Large pictures are decoded on the computer to shrink them. Pictures above 50 megapixels are not decoded, and only two are worked on at a time.
-   Jobs belong to the session that started them. Signing a device out stops its jobs.
-   A bulk action is planned again by the backend when it starts, so a client cannot add files to a plan it was shown. Each file is checked once more right before it changes.
-   Downloads of many packages use a random ticket that only a signed-in device can ask for. It works once and expires after a minute.
-   Files are deleted to the Recycle Bin only.

### 11. Looking online: reviewed before release (Jan 2027) -> **HARDENING**
**Description:**
YAVAM can search the VaM Hub and download packages from it. Everything the Hub answers is untrusted, and looking something up tells the Hub about the user.

**Measures Applied:**
-   Off by default. The host checks the setting for every call, and only the computer itself can turn it on (`pkg/manager/online.go`).
-   Guests cannot reach the `/api/online/*` routes. Results name only libraries the device may see.
-   API requests refuse redirects. Downloads accept only HTTPS addresses of known hosts, checked again after each redirect, so an answer cannot point YAVAM at the local network.
-   File names from the Hub must be valid package names before they become a path. Downloads have an upper size limit, must arrive complete and be a readable package, and never overwrite one.
-   Page addresses are built from the numeric id and never taken from an answer. Descriptions are shown as plain text.
-   Requests carry no information about YAVAM or the user.

### 12. Names a browser may open YAVAM by: reviewed before release (Jan 2027) -> **HARDENING**
**Description:**
The web server answers only to names it knows, which stops a foreign website from reaching it through a changed DNS entry. The computer can now be asked about a name that was refused, and that name comes from an untrusted request.

**Measures Applied:**
-   Only the computer itself is asked and can answer. No route of the web server reads or changes the list (`app_auth.go`).
-   A refused name is parsed like a typed one and dropped if it is not a plain host name. It is shown as text.
-   At most six refused names are remembered, and 50 answered ones. After two ignored questions YAVAM asks nothing for an hour, so a stream of requests cannot nag someone into agreeing.
-   The buttons of the question do nothing for the first second, so a click meant for something else cannot allow a name.
-   Allowing a name only lets a browser reach the sign-in page under it. Signing in and the permissions of libraries stay the same.

### 13. The user's own scenes and presets: reviewed before release (Jan 2027) -> **HARDENING**
**Description:**
YAVAM reads the `Custom` and `Saves` folders of a game to find out which packages the user's own files need. These files are private and irreplaceable, and lie outside the configured libraries.

**Measures Applied:**
-   Read-only: the reader (`pkg/services/ownfiles`) opens files for reading and has no function that writes, moves or deletes.
-   The folders follow from the configured libraries. No request can name one, and no route hands out an own file.
-   Further folders can be added only on the computer itself, and only if they hold `Custom` or `Saves`.
-   Folders, unread files and pictures have no route in the web server. A picture is opened only beside an own file that YAVAM has read, and up to 16 MB.
-   The answer about unused packages names only packages the device may see, and no library it cannot open.
-   Devices learn only that own files use a package in a library they may see. Names, folders, kinds and their number are removed by the backend, which a test checks in the raw answers. Guests are refused.
-   The event that says something changed carries no data.
-   Names and paths of own files are not logged.

### 14. Packages that were taken down: reviewed before release (Jan 2027) -> **HARDENING**
**Description:**
To find packages that the VaM Hub no longer has, YAVAM looks up packages of the user's libraries there, about once a day and without a click. That tells the Hub more than a search does.

**Measures Applied:**
-   Nothing is asked while looking online is off, which is the default. The privacy settings and the first use of Discover say that this happens.
-   Only names that the Hub's public list contains, or that were seen there before, are sent. Names of private or paid packages from elsewhere are not.
-   Guests are refused (`/api/packages/taken-down`). Other devices get answers only about packages in libraries they may open, and are never told that a hidden library holds a copy.
-   The event that says something changed carries no data. Package names are not logged.
