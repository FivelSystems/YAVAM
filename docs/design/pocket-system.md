# Design: Pocket and the action window

> **Status:** Built for 1.4.
> **Roadmap:** [Pocket](../roadmap/pockets.md).

The pocket is a set of packages collected while browsing. Every bulk action runs
through one window, which shows exactly what would happen and needs one press to
start. The same window serves the pocket, a selection, a filter group and a single
package.

## The pocket

- Kept per device in `localStorage` (key `pocket`), as a list of file paths and, for
  packages found online, offer keys (`hub:<id>`). A pocket is a per-device working set,
  like a selection, so it is neither host configuration nor package data. The
  `pockets` and `pocket_items` tables of an early migration are unused; migrations are
  append-only, so they stay.
- A file and its `.disabled` name count as the same entry, so a package stays in the
  pocket when it is enabled or disabled. Copies of one package in two libraries are two
  entries, counted once in the badge.
- An entry that cannot be found is never dropped automatically: a library on an
  unplugged drive would empty the pocket. The window says how many are missing and
  offers to take them out.
- Dropping something from the pocket can be undone from the notification.
- A finished action takes out what succeeded and keeps what failed or was stopped.

## One planner

The plan is made by `pkg/services/actions` on the host, never in the interface:

1. The interface sends a request: action, picked files, target libraries, and the
   choices made (dependencies, used packages, single copies turned on or off).
2. The planner resolves it against the in-memory index and returns one row per package
   and one *copy* per file it would touch, each with a state (`run`, `skip`, `done`,
   `blocked`) and the reason.
3. Starting sends the same request together with the copies the window showed. The plan
   is made again, and **nothing outside the confirmed list runs**. A change on disk in
   between can therefore only make an action smaller.

Dependencies follow the family rule used everywhere else: an exact version if it is
there, otherwise the newest copy, looked up in the same library first. Rights of the
asking device are checked per library while planning and again when starting.

The accepted plan becomes a job. Jobs run one at a time per drive lane, can be stopped
and continued, and check each file again right before touching it.

## The window

| Part | Content |
|---|---|
| Actions | Download, Enable, Disable, Install, Delete. Each says what it would do, and is off when it would do nothing or the device may not do it. |
| Libraries | Where the action applies, or where to install. Each says how many of the packages it already holds. |
| Choices | *Include dependencies*, with single packages to leave out; *Even if other packages depend on them* for disabling and deleting. |
| Wall of tiles | One tile per package, dependencies folded under the package that brings them. Pressing a tile leaves it out or back in. |
| Footer | The effect in one sentence, count and size, and the button. |

- Leaving out a package also leaves out the dependencies only it needs.
- Deleting asks a second time. That step names packages without another copy, paid
  packages, packages that would miss something, and what other packages keep.
- Deleted files go to the Recycle Bin.
- Opened for specific packages while others are in the pocket, the window works on
  those alone and offers to include the pocket.
- After starting, the window can be closed; the work continues in the jobs card.

## Downloading

On the computer, a download is saved as one ZIP through the system's save dialog, as a
job. A browser asks for a one-time link that is valid for one minute, and the ZIP is
streamed without a copy on the host. The limits of each library are checked on the host;
the window shows them as meters.

## Ways in

| From | What happens |
|---|---|
| Menu of a card, the selection bar, a filter group, the details panel | The window opens with the action chosen. Disabling a single package stays immediate. |
| `A` / `Shift+A` | Add to / take out of the pocket. |
| `I`, `Shift+I`, `T` | Install, delete with dependencies, enable or disable. |
| Pocket button in the menu | The window asks what to do. |

All shortcuts can be changed in the settings, and none fires while a window is open.
