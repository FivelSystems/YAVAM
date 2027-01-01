# Advanced library management

> **Status:** 🔨 Building · **Horizon:** Now · **Targets:** 1.4 · **Risk:** security-sensitive · **Depends on:** [SQLite foundation](sqlite-foundation.md).
> [Roadmap index](../ROADMAP.md) · [Technical design](../design/library-management.md).

Full control over every library from one window, and a decision per library about
what other devices may do with it.

## Delivers

- **One window for all libraries.** Open, reorder, name, add and remove them. A
  library can be scanned without opening it first.
- **Shown together.** Several libraries can share one grid. It is only a way of
  looking: every package stays in its folder, keeps the status it has in its own
  library, and names the library it is in.
- **The whole library at once.** Duplicate it to another folder, save it as one ZIP
  file, or point YAVAM at its new place after moving the folder by hand.
- **Rules for other devices.** A library can be hidden, locked behind its own
  password, or opened for looking, downloading, downloading many at once, and making
  changes, each on its own. A sentence sums up what the switches add up to.
- **Running work stays visible.** Long copies, installs and deletions run in the
  background with one card that shows how far they are, and say afterwards what was
  left out and why.

## Principles

- The computer that runs YAVAM is never asked for a password and never limited.
- A new library can be looked at and downloaded from by signed-in devices, but not
  changed, until its owner says so. Libraries from earlier versions keep what devices
  could do before.
- Removing a library from YAVAM never deletes a file.
- Whoever types a wrong library password stays signed in.
