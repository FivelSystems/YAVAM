# Design: Saving packages as one ZIP

> **Status:** Built for 1.4 as the *Download* action of the
> [pocket window](pocket-system.md) and as *Save as ZIP* of a library.

Several packages, with or without their dependencies, can be saved as one `.zip`.

- **One core, two sinks.** The archive is written entry by entry to a writer, so it is
  never held in memory. The desktop passes a file the user picked in the save dialog;
  the web server passes the response.
- **No compression.** `.var` files are ZIP archives already.
- **Nothing is left behind on the host** by a browser download. A desktop save that
  fails or is stopped removes its unfinished file.
- **No resume.** A streamed archive has no fixed length to continue from, so a broken
  browser download starts again.
- **Layout.** The picked packages are at the top of the ZIP, everything that only came along
  is in a folder named `Dependencies`. A package that was picked itself stays at the top,
  even if another one depends on it.
- **Names.** One picked package gives the ZIP its own name, several give a name with the
  date. The save dialog allows another one.
- **Security.** Each file is validated against the configured libraries and the rights
  of the device. The browser receives a one-time link that is valid for one minute, so
  no session token appears in an address.
