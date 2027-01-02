# VaM Hub integration + Discover + Cleanup view

> **Status:** 🔨 Building · **Horizon:** Now · **Targets:** 1.4, 2.0 · **Depends on:** [pockets](pockets.md).
> [Roadmap index](../ROADMAP.md) · **Spec (cleanup feeder):** [design/pocket-system.md](../design/pocket-system.md) ·
> **Spec (Discover):** [design/discover.md](../design/discover.md) ·
> **Spec (Hub HTTP surface):** [design/vam-hub-api.md](../design/vam-hub-api.md).

Connect YAVAM to the VaM Hub to resolve missing dependencies, discover content, and
reclaim disk space — all reviewed through the same pocket modal.

## Delivers

- **Find missing.** A package with missing dependencies offers to get them, first from
  the other libraries and then, when asked, from the VaM Hub. Built for 1.4.
- **Discover.** Browse the Hub inside YAVAM with the same cards, search and side panel as
  the library. Shows what is installed, missing or has an update, and installs through
  the pocket. Nothing is looked up online before the user allows it. Built for 1.4, as a
  beta.
- **Own scenes count.** The scenes, looks and presets a user saved in the game are read, never
  changed, so that YAVAM warns before a package goes that they need. Built for 1.4
  ([spec](../design/own-files.md)).
- **Taken down.** Marks packages that the Hub no longer has, and warns before the last copy
  of one is deleted. Built for 1.4 ([spec](../design/taken-down.md)).
- **Other sources.** Undecided. WebDAV/Nextcloud is feasible; Google Drive, MEGA, and
  torrents are out of scope.
- **Library Cleanup view.** Finds duplicates, obsoletes, corrupt files, and
  freely-available-online content, then loads a proposed plan into the pocket for
  review — never executes directly. Corrupt files can be replaced from the Hub. Built for
  1.4 ([spec](../design/cleanup.md)).

## "Clear Available Online" safety line

Paid content is never at risk: `PC` / `PC EA` packages are never included in a
cleanup deletion, and anything not freely downloadable is offered as "Open in
Browser" only. Enforced backend-side regardless of frontend state. Rules in the
[spec](../design/pocket-system.md).
