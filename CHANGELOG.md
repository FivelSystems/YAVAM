<!-- IMPORTANT NOTE - READ BEFORE WRITING
    This file follows the [Keep a Changelog](https://keepachangelog.com/en/1.0.0/) format. 
    Please ensure all future entries adhere to this standard.
    Always add entries to the top of the file, and use wails.json as the source of truth for current version numbers.
-->

# Changelog

## [Unreleased]

### Added
- **Your Own Scenes Count**: YAVAM now reads which packages your own scenes, looks and presets use, without ever changing them. Before you delete or disable a package, it says which of your files would stop working, and it leaves such packages alone unless you say otherwise. They also appear under **Used by**, and Cleanup takes them into account. Your files show their pictures. You can turn reading off for a library, let YAVAM only read a folder with `Custom` and `Saves` that is not a library, and see which files could not be read and why. Other devices only learn that your files use a package, not which ones.
- **Unused Packages**: The filter **Unused** (`status:unused`) finds packages that no other package and none of your own scenes, looks and presets needs, in any library. While a library or some of your files are not read yet, it says so and shows none instead of guessing. It replaces *Nothing depends on it*, which did not know about your own files.
- **Taken Down Packages**: With looking online turned on, YAVAM marks packages in your libraries that the VaM Hub no longer has, and says when it last saw them there. The filter **Taken down** (`status:taken-down`) shows them all. Before you delete your last copy of one, a red box warns that you may not get it back. For this, YAVAM looks up the packages that the Hub's own list names about once a day.
- **Other Names for This Computer**: When a device opens YAVAM by a name it does not know, such as the one Tailscale gives your computer, a notification on the computer asks whether to allow it. Ignored names do not ask again. **Settings → Web server** lists the allowed and the last refused names.
- **Add Files to Several Libraries**: The window for adding files can copy them into more than one library at once, and says for each file where it is new. In every list of libraries a click picks one, and **Ctrl+click** or its checkbox adds more.
- **Guests Know They Are Guests**: A browser that only looks around now says so at the top and has a **Sign in** button. It no longer offers Discover, Cleanup and the Pocket, which guests cannot use.
- **Lost Connection on Phones and in Browsers**: When YAVAM does not answer, the page says so, keeps the packages on screen and carries on by itself once the connection is back. Lists are also refreshed when you return to the page after a while.
- **Load the List Again**: Devices that may not scan have a button that gets the latest list from the computer. On phones, this button and the scan button are now beside the search.
- **Instant Grid on Launch**: Opening a library now shows its packages immediately from the local index while a fresh scan reconciles with disk in the background — no more waiting on an empty grid. Files deleted since the last scan drop off automatically once the scan completes.
- **Cross-Library Dependencies**: In the details panel, a dependency or "Used By" entry that lives in a *different* library is now labelled with that library's name and is clickable — clicking switches to that library and **locates & highlights** the package in the grid (your current selection and open panel stay put). Those rows are coloured by the target's enabled/disabled state, so only the library label is blue. Previously such entries were unclickable and could leave the grid empty.
- **Ratings & Favourites**: You can now rate a package from **1 to 5 stars** and mark it as a **favourite**. Right-click any package to set its rating or toggle the heart; ratings and favourites are then searchable and filterable from the **Filters** panel (the star row, *Favourites*) or the search bar (`rating:4`, `rating:>=3`, `favorite:true`). A rating applies to the whole package family, so every version shares it, and your choices persist in the local database. (Desktop for now; the mobile/web entry point arrives with the upcoming card redesign.)
- **License Filter**: Filter packages by their declared license from the **Filters** panel or the search bar (`license:pc`, `license:cc-by`, `license:pc-ea`). Each license matches only itself, so `license:cc-by` does not include `CC BY-SA`; combine several (`license:pc +license:pc-ea`) to cover more. Paid (`PC`, `PC EA`) licenses are highlighted, since that content cannot be re-downloaded for free. Packages that declare no license are grouped under *Unspecified*.
- **Jump to Any Page**: On desktop, the `...` gap in the page numbers is now a button that opens a small box where you can type a page number. On mobile, tapping **Page N of M** opens a sheet with a number field and a slider. A page outside the valid range moves to the nearest valid one.

- **Themes**: **Settings → Appearance** offers ten built-in themes. **Classic**, the default, keeps the blue and gray of earlier versions; the others go from Rose to AMOLED, Light, Catppuccin and Base16 Ocean. You can also make your own from a few colours, let YAVAM surprise you, and export or import theme files. The app icon follows the theme in the title bar, the taskbar, the tray and the browser tab. Text stays readable whatever colours you pick. Corner shape and the amount of movement can be changed too. Each device keeps its own choice.
- **Libraries Window**: The library button opens a window with every library. Give each one its own name, drag them into order, scan one without opening it, choose whether its subfolders are read, point it at a new folder after you moved it, duplicate it, save it as one ZIP file, or remove it from YAVAM, which never deletes a file.
- **Libraries Shown Together**: Tick several libraries, or press **All libraries**, to see them in one grid. Each package names its library, and `library:name` finds the ones in it.
- **Rules per Library for Other Devices**: Hide a library from other devices, lock it with its own password, or decide whether they can download, download many at once, and make changes. New libraries can be looked at and downloaded from, but not changed, until you allow it. Libraries you already have keep working as before.
- **No More Game Folder as a Library**: Packages that are added next to `VaM.exe` are never loaded by the game. When you pick the game folder, the folder around it, or its `Custom` or `Saves`, YAVAM now says so and offers `AddonPackages` with one click. If one of your libraries is on such a folder, it keeps working, but adding packages is paused and **Fix it…** switches it to `AddonPackages`. It shows every package outside that folder first, can move them along, never replaces a file, and only switches when all of them have arrived.
- **Running Work in One Card**: Long copies, installs and deletions run in the background and show how far they are. You can stop and continue them. Afterwards YAVAM says which files were left out and why, and can try those again.
- **Pocket**: Collect packages while you browse, across pages, searches and libraries, with the pocket button on a card or the **A** key. The pocket keeps its content on each device. Its window downloads, enables, disables, installs or deletes everything in it, and first shows every package it would touch, with the dependencies that come along.
- **One Window for Bulk Actions**: Menus, the selection bar and shortcuts now open the same window, which replaces the separate install, delete and optimization windows. Packages that others still need are left alone unless you say otherwise, single packages can be left out, and deleting asks once more and names what you would have no copy of. When packages are saved as a ZIP, the ones you picked are at the top and everything they need is in a `Dependencies` folder; with a single picked package, the ZIP has its name.
- **Discover (Beta)**: Look through the VaM Hub without leaving YAVAM. It works like the library: the arrow keys, **Shift+arrows** for pages, **Ctrl+click**, **Shift+click** and the ticks for picking several, and the same shortcuts for the Pocket and installing. It has the library's search bar as well, with the same terms: **missing here**, **updates**, prices and categories can be combined. Packages that were taken down from the Hub are not offered, although its list still names them. Cards say what you already have, what has an update and what this library is missing, and packages install together with their dependencies. Copies in your other libraries are used before anything is downloaded. Looking online is off until you turn it on, and can be turned off under **Settings → Privacy**.
- **Find Missing Dependencies**: A package with missing dependencies now has a **Find missing…** button. It looks in your other libraries first and, if you ask it to, on the VaM Hub, then gets what you leave ticked.
- **Selection Bar**: Picking several packages shows a bar below the grid with the number selected and buttons to enable, disable or delete them. On desktop, every card has a tick, so **Ctrl** is no longer needed to pick several.

### Changed
- **First Start, Sign-In and Small Windows**: Setting up YAVAM for the first time, signing in, adding files, updating and every other small window now match the new look. The first start also lets you pick a theme, and without a library YAVAM shows where to begin.
- **Settings Page**: Settings are now a page of their own, in sections: General, Appearance, Browsing, Privacy, Libraries, Web server, Your data, Shortcuts, and Updates and about. **Find a setting** searches all of them, also by other words, and leads to the right place. Every change applies at once, without Save or Cancel. Pairing a device, changing the password and starting over have their own windows, and **What's new** can be opened again at any time.
- **Web Server**: Each device shows whether it is active now or when it was last seen. Stopping the server while a device is connected, or closing YAVAM while the server runs, first asks and names who would be cut off. Closing also offers to keep YAVAM running in the background. The port can be changed without stopping the server by hand.
- **Web Server Activity**: The console is replaced by a short list of what other devices did: who paired, signed in or was disconnected, wrong passwords and codes, refused connections, and packages enabled, disabled or deleted. The last 200 entries are kept after closing YAVAM. Technical messages now go to the log file.
- **New Look**: The whole app has a new design, with a floating menu and details panel, larger rounded pictures and softer colours, and a new app icon to match. Problems appear as a small label on the picture, such as *1 missing* or *Duplicate*. Pointing at a card shows buttons for favourite, enable or disable, and more.
- **Cleanup**: A new screen in the menu finds duplicates, old versions and corrupt files in the open library and suggests what could go. For duplicates you choose which copy to keep: the one in a folder, the newest or the oldest, or press the copies yourself. A bin on a picture always means that it will be deleted, and each section is reviewed on its own, so marked duplicates do not get in the way of freeing up space. When the chosen rule cannot decide about some duplicates, Cleanup says how many are left for you. Right-click a package, or hold your finger on it, for its full menu. Old versions that another package still asks for start without a mark. With looking online turned on, it also lists healthy packages you could delete to free up space, because the VaM Hub has them to download again at no cost, and replaces corrupt files with good ones. Packages that others depend on are listed apart, with how many need each of them, and the last step says what will not work until you download them again. Paid packages are never listed there. Right before one of these goes, YAVAM asks the Hub again and compares the file with the download; if it was taken down, changed or the Hub does not answer, your file stays. Nothing is deleted until you review the full list, every file is checked again on disk right before, and everything goes to the Recycle Bin.
- **New Layout**: The side panel is gone, so packages get its space. A menu on the left holds your libraries, one-click categories (Looks, Scenes, Clothing, Hair, Poses, Assets, Plugins) and settings; picking a category replaces the previous one, picking it again shows everything, and **Ctrl+click** picks several. Its **Fold** button, the **B** key or a setting shrink it to icons, whose names appear when you point at them. On phones it is a bar at the bottom that you swipe down or up to hide or show the names, with libraries and categories at the top. The toolbar now also shows the package count inside the search field, the current sort order and, in wide windows, an image size slider. Creators is shown grayed out as coming soon.
- **Notifications**: Messages have a new design and stay longer when there is something to read or choose; errors stay until you close them, and on phones you can swipe a message away. A library scan is now one notification with its percentage that turns into the result: what is new, gone or corrupt, or what went wrong in plain words. You can hide it, and the library button in the menu keeps showing the progress.
- **Closing While Work Is Running**: YAVAM now asks before closing when something is not finished, and names it.
- **Pagination Footer**: The page controls are larger on phones and tablets (44 px, with more space between them), and show **Page N of M** there. On desktop the page numbers are a plain centred row with only the current page filled, which keeps its length so the arrows never move while you page, and the item range (for example *51–100 of 1,234*) is on the left. The footer now sits below the grid in a fixed place instead of floating over the last row, and no space is reserved for it when everything fits on one page. Every control has an accessible name and the current page is announced to screen readers.
- **Filters Inside the Search Bar**: The search bar is now the only place that filters. Its **Filters** button (or **Tab**) opens a panel with everything you can search by: status, category, price, creator, library, rating, favourites, size, tag and license, how many packages each one has, and the term that finds it. What you pick appears in the bar as a term such as `status:disabled`, and what you type is marked in the panel. Press a term to switch between showing only those packages and hiding them. The bar always stays on one line: older terms fold into a "+2" when they do not fit. Suggestions cover every filter, also by the name it has in the panel, such as *Taken down* or *No dependencies*, and show how many packages match. **Enter** completes a half-typed value, and names with spaces can be typed as they are. Right-clicking a status, category or creator still offers its bulk actions; right-click the **Filters** button for all packages.
- **Package Details**: The details panel now shows everything in one scroll, without tabs: a large image, the name and rating, the main action, any problem with its explanation, previews of what is inside, then dependencies and packages that use it. Items without a preview are folded away at the end. You can enable or disable a package from the panel, step to the previous or next one, and filter long dependency lists. Healthy packages in those lists no longer have a colour, so problems stand out. The panel has a fixed width beside the grid, lies over it in narrow windows, and fills the screen on phones, where pressing a dependency opens it.
- **Two Packages per Row on Phones**: On phones the grid always shows two packages side by side. A phone starts with the list until you choose the grid.
- **Need Attention**: One toolbar button gathers every package with missing dependencies, obsolete versions, duplicates or corruption. It is hidden when there are none.
- **One Name per Status**: Typed and picked statuses now use the same words: `status:missing`, `status:obsolete` and `status:duplicate`. Older spellings such as `status:missing-deps` still work when typed. `status:duplicate` now finds identical copies; other versions of the same package are `status:obsolete`.
- **Dependencies**: Updated the Go backend (Wails 2.17, `x/crypto`, `x/net`, `x/text`, `x/sys`) and the frontend toolchain (Vite 7) to current patched releases.
- **Local Database (Foundation)**: Package and library metadata is now indexed into a local SQLite database, laying the groundwork for faster startups, persistent ratings/favourites, and upcoming features. Libraries listed in an older `config.json` are imported once on launch, so the change is backward-compatible. The database now holds your library list together with ratings, favourites and notes, so back up `yavam.db` before deleting it.
- **Dependency Version Fallback**: Clicking a dependency whose exact version isn't installed no longer dead-ends with "specific version not found". YAVAM now takes you to the newest available copy — locally or in another library — with a heads-up that the exact version wasn't found.
- **Scan Progress on Package Cards**: Package cards no longer fade in when the grid loads or you change page. While a library scan is running, packages not yet fully read now show their name, creator and version with a subtle shimmer on the thumbnail, which turns off if your system prefers reduced motion.
- **Scan Progress Follows the Grid**: While a library scan runs, cards never move. On a first scan the grid appears as soon as the file list is complete, in your sort and filters, with each card showing the name, version and creator read from its file name. Visible cards then fill in their thumbnail and details in on-screen order as each package is read, with a brief fade. Cards already known from a previous scan, and cards you page to, appear final with no animation. The fade is turned off if your system prefers reduced motion.

### Fixed
- **Adding Files from a Phone**: A new button in the library adds packages from a phone or browser. Before, files could only be dropped onto the page, which a phone cannot do.
- **Large Pictures**: Very large package pictures are made smaller before they are shown. Some were up to 17 MB, which was slow on phones.
- **Scans on Other Devices**: Phones and browsers now show when a library is being scanned on the computer or on another device, and get the new list when it is done.
- **Missed Updates**: After a slow or lost connection, phones and browsers now catch up by themselves instead of showing old packages or work that never ends.
- **Dependencies in the Details**: The list of dependencies now follows the same rules as the rest of YAVAM. On phones and in browsers it also finds packages in your other libraries, instead of calling them missing. Packages that come with Virt-A-Mate no longer count as missing, and a corrupt file no longer counts as a copy.
- **Made-Up Filter Values**: A status that does not exist, such as `status:foo`, now finds nothing instead of every package, and `-status:foo` no longer hides everything.
- **License and Price After a First Scan**: Packages that were just read for the first time counted as free and without a license until the library was opened again.
- **Scans That Never Ended in a Browser**: With a large library or a slow connection, a browser could miss that a scan was over and wait forever. It now also notices when a scan was refused or replaced by another one, and says so.
- **No Packages Found While Loading**: The list now says that it is loading, instead of claiming that the library is empty or showing the packages of the previous library.
- **Gap at the Bottom on Phones**: The whole page could be scrolled, which left an empty strip below the menu.
- **Adding Files**: When one of several files could not be added, the desktop app said that none were. Each file now gets its own result, and a copy that fails no longer leaves half a file in the library. Files added to a library that is not open now show up in it, also on other devices.
- **Windows Keep What You Typed**: A click beside a window or the Escape key no longer discards a typed password, a picked folder, files waiting to be added or packages unticked by hand. Escape closes only the topmost window, and a window that is still working can no longer be left halfway.
- **Files Dropped While Adding**: Files dropped onto YAVAM while it was adding others were lost. They are now offered right after.
- **Versions That Did Not Exist**: Some packages name a version inside that differs from their file name, which made YAVAM report updates for packages that were current and compare old versions wrongly. The creator, name and version now come from the file name, as in Virt-A-Mate.
- **Fewer Disk Reads**: The package count of every library was found by reading all library folders again after each change. It now comes from the index.
- **Locate Package Lands on the Right Page ([#154](https://github.com/FivelSystems/YAVAM/issues/154), [#155](https://github.com/FivelSystems/YAVAM/issues/155), [#156](https://github.com/FivelSystems/YAVAM/issues/156), [#157](https://github.com/FivelSystems/YAVAM/issues/157))**: Locating a package, including one in another library, now ends on the page that contains it, with the package highlighted. Before, it could land on page 1 when an active search had to be cleared, when the target library had no saved index yet, or when the pending request matched the previous library's list. A locate that cannot be completed is now dropped with a message, and switching libraries by hand returns to page 1.
- **Removing a Library Stops Its Scan ([#149](https://github.com/FivelSystems/YAVAM/issues/149))**: Removing a library while it was being scanned left the scan running and the grid in a half-cleared state. The scan now stops as soon as its library is removed (scans of other libraries are untouched), and the grid is emptied.
- **Scans Only Run on Your Configured Libraries ([#146](https://github.com/FivelSystems/YAVAM/issues/146))**: A scan could silently add a folder to your library list if the app remembered it from an earlier session, which showed packages while the app said "No Library Selected". Scans are now refused for any folder that is not a configured library, a scan that finishes after its library was removed no longer brings it back, and the app forgets a remembered library the host no longer lists. The app waits for the host's library list before loading anything, shows a clear message with a **Retry** button if that list cannot be loaded, an **Add library** button when there are no libraries, and an error message when a folder cannot be added.
- **Escape Inside Text Fields ([#118](https://github.com/FivelSystems/YAVAM/issues/118))**: Pressing Escape while typing in a text field (for example the search bar) no longer triggers an unrelated keyboard shortcut such as the privacy toggle. Text fields now never fire app shortcuts.
- **Links No Longer Break the App**: Clicking a web link (for example in the "What's New" window) now opens it in your system browser instead of navigating inside the app. Previously such a link took over the app window with no way to go back, and the app had to be restarted to recover.
- **"Used By" Now Works ([#45](https://github.com/FivelSystems/YAVAM/issues/45))**: Reverse dependency lookup was matching on the exact versioned id, so a package that was clearly required by others showed an empty "Used By" — because dependents almost always reference it via `.latest` or a different version. Dependencies are now linked by package family (creator + name), so "Used By" resolves regardless of version, **across all your libraries**, and orphan detection is no longer thrown off by `.latest` references. "Used By" entries are also de-duplicated (they no longer repeat the same package several times).
- **Stable Dependency List**: The details panel now lists a package's **direct declared dependencies** in a fixed order that no longer changes when you switch libraries — only each entry's status updates (present here, found in another library, or missing). Previously it rendered a library-relative resolved *tree* whose contents and order shifted every time you changed libraries.
- **Library Not Loading on Launch**: Fixed a regression where the initially-selected library could come up empty until you pressed Rescan.
- **Missing / Vanishing Packages**: Fixed a regression where referencing a library under a different drive-letter or folder casing (e.g. `D:\VaM` vs `d:\vam`) could create duplicate index entries and make packages appear to disappear. Library paths are now matched case-insensitively while their original display casing is preserved.
- **Smoother Scanning**: The grid no longer flickers or feels sluggish while a scan runs. Cards only update when their data actually changes, so you can browse uninterrupted as content fills in the background.
- **Custom Data Folder Covers Everything**: When `YAVAM_DATA_DIR` is set, settings, sign-in data, logs, thumbnails and factory reset now use that folder too. Previously only the database did.
- **Test Isolation**: Automated tests and development builds no longer open or write to the real application database.
- **No More Console Flash on Copy**: Copying a package (`CTRL+C` or the context menu) no longer briefly pops up a console window. File copying now uses the native Windows clipboard directly instead of launching PowerShell in the background.
- **Visible Packages First on Re-scan ([#133](https://github.com/FivelSystems/YAVAM/issues/133))**: On a library re-scan, the packages visible on screen are now identified first, instead of the page focus being lost when it arrived before the scan started.
- **Cancelled Scans Keep Your Library ([#131](https://github.com/FivelSystems/YAVAM/issues/131))**: Cancelling a library scan no longer removes packages from the library index or shows the scan as completed.
- **Faster Repeat Scans ([#130](https://github.com/FivelSystems/YAVAM/issues/130))**: Library scans are faster on repeat runs: cached thumbnails are no longer read back or re-extracted from each package.
- **Faster Thumbnails ([#129](https://github.com/FivelSystems/YAVAM/issues/129))**: Package thumbnails now load from the thumbnail cache instead of re-reading each package, so browsing images is faster.
- **Local Database Settings ([#132](https://github.com/FivelSystems/YAVAM/issues/132))**: The local index database now actually runs in write-ahead (WAL) mode with foreign keys enforced, so saves are faster and deleting a library or pocket removes its dependent rows. Stray rows left behind by older builds are cleaned up on launch.
- **Library No Longer Empty After Signing In From a Browser**: Signing in from a new browser or phone could show an empty library until it was rescanned, because the scan finished before the page was connected to receive it. The page now connects as soon as you sign in and waits for that connection before scanning.
- **Scan Updates Stay in Their Library ([#52](https://github.com/FivelSystems/YAVAM/issues/52))**: When several devices are connected, a scan of one library no longer adds its packages or progress to a device that has a different library open.
- **Grid No Longer Empty After Switching Libraries ([#137](https://github.com/FivelSystems/YAVAM/issues/137))**: The library grid no longer shows empty after switching to a smaller library, or narrowing the search or filters, while on a later page. The view now moves to the last valid page.
- **Privacy Mode at First Start**: Thumbnails could appear unblurred for a moment while YAVAM was still reading its settings on a first start. They now stay blurred until the settings are known.
- **Selection Kept After Enabling or Disabling**: Enabling or disabling a package lost its selection and left the details panel showing its old state. Both now follow the package.
- **Safer Database Upgrades ([#83](https://github.com/FivelSystems/YAVAM/issues/83))**: If YAVAM closes in the middle of a database upgrade, the upgrade is now undone and runs again at the next start. Before, a half-finished upgrade could stop the database from opening.
- **Escape Closes One Thing at a Time**: Pressing Escape in a menu or a phone sheet also cleared the selection and closed the details panel behind it. It now closes only the menu or sheet.
- **Hidden Names in the Details Panel**: The privacy options that hide package and creator names now also apply to the details panel.
- **Bulk Actions on Packages Without Dependencies**: Enable All, Disable All and the other right-click actions did nothing for the *Standalone* status. Bulk actions now reach exactly the packages the filter shows.
- **Safer Library Optimization ([#86](https://github.com/FivelSystems/YAVAM/issues/86))**: Optimizing no longer keeps an unreadable newer version in place of a working older one, treats unrelated files without a readable name as copies of each other, or keeps a disabled copy when an enabled one exists. If the version to keep cannot be enabled, its other versions are left alone, and packages that could not be enabled or disabled are now listed as errors. It also waits until every package has been read, for example after a cancelled scan.
- **"Used By" Lists Only Packages You Have ([#60](https://github.com/FivelSystems/YAVAM/issues/60))**: A package's "Used By" list no longer shows packages that were deleted or whose library was removed. Those leftovers could also hide that a package is safe to remove.
- **No More Broken Pictures in the Browser**: On phones and in a browser, a package without a picture showed a broken image. It now shows the same pattern as in the app.
- **List View on Phones**: Phones now start with the list, which fits more on a small screen. A view chosen on a device is remembered there.
- **Opening YAVAM by Another Name**: A device that used a name YAVAM did not know, such as the one Tailscale gives a computer, was refused, and allowing the name meant editing a file. **Settings → Web server** now shows the refused name with a button to allow it, and the device is told what to do.
- **Folder Window No Longer Freezes the App**: YAVAM stood still while Windows prepared a folder or file window, which could take seconds with a sleeping drive. It now stays alive and says what it is waiting for.
- **Random Package Marks the Right One**: The random package key opened one package in the details while the grid kept another one marked. The grid now goes to the random package and marks it.
- **Folder Window No Longer Closes the App**: Asking for a folder or backup file again while that window was already open closed YAVAM. The second request is now ignored.
- **Add Library Hidden in Browsers ([#99](https://github.com/FivelSystems/YAVAM/issues/99))**: The library list no longer offers **Add Library** in a browser, where it did nothing. Libraries are added in the desktop app.

- **Settings That Did Nothing**: The limit of notifications, the server port, the factory reset and the **Ctrl+,** shortcut had no effect, and now work. Starting over asks you to type a word first, and lists what is erased and what stays.
- **One Restart at a Time**: Starting over or restarting after an update can no longer open YAVAM twice, which could leave one copy running without saving anything.
- **Clearing Saved Images**: YAVAM now says when they were cleared and how much space that freed, or how many could not be removed.
- **Shortcut Conflicts**: A key combination that already belongs to another action is now refused, and the message names that action.

### Security
- **Library Optimization Hardening**: Removed an unused internal endpoint that could permanently delete files without going through the Recycle Bin ([#112](https://github.com/FivelSystems/YAVAM/issues/112)). Deleting to the Recycle Bin during Library Optimization now correctly distinguishes "already gone" from "successfully moved to the Recycle Bin" instead of counting both as freed space, and refuses to delete on network or removable drives (where Windows generally has no Recycle Bin and the delete would otherwise be silently permanent) ([#110](https://github.com/FivelSystems/YAVAM/issues/110), [#111](https://github.com/FivelSystems/YAVAM/issues/111)).

## [1.3.25] - 2026-12-30

### Fixed
- **Reliable Restart After Updating**: YAVAM now restarts even when Windows does not allow the new process to be separated from the old one. If a restart still fails, a message asks you to reopen the app instead of nothing happening.
- **Failed Update Downloads Keep Your Version**: When the download of an update fails, the installed version is left as it is. Previously an error page from the server could replace it.

### Security
- **Update Verification**: An update is installed only when its signature matches YAVAM's signing key.

## [1.3.24] - 2026-11-07

### Fixed
- **"What's New" No Longer Shows Unreleased Features**: The in-app changelog dialog shown after an update previously displayed the entire changelog file, including notes for work still in progress on a future version. It now only shows notes for versions you've actually received — everything since the last version you saw, never anything not yet released.

## [1.3.23] - 2026-11-07

### Fixed
- **Library Optimization — Safer Deduplication**: Consolidating duplicate packages could, in a specific collision case, send the copy you meant to keep to the Recycle Bin without any warning, if another file already occupied its destination name. This no longer happens — the conflicting group is now skipped with a clear error instead of losing content.
- **Library Optimization — Accurate "Space Saved"**: The reported space saved after optimizing or deleting packages no longer counts files that had already been removed, or files whose deletion actually failed. The optimization screen now also clearly reports when it finished with errors.
- **Package Deletion — No More Misleading "Permanent"/"Liberated" Wording**: Deleting packages — whether through the normal Delete dialog or Library Optimization — always moves files to the Recycle Bin rather than deleting them outright. Wording that implied otherwise, or that space was freed immediately, has been corrected: space is only truly freed once you empty the Recycle Bin yourself.

### Security
- **Library Optimization — Unsafe Drive Protection**: YAVAM no longer attempts to send files to the Recycle Bin on network or removable drives, where Windows generally has no Recycle Bin and the operation would otherwise silently become a permanent, unrecoverable delete.
- Removed an unused internal endpoint that could permanently delete files without using the Recycle Bin at all. It required an authenticated session and was never called by any client, so this is hardening rather than a disclosed vulnerability.

## [1.3.22] - 2026-11-07

### Added
- **Device Pairing**: Sign in a phone or tablet with a one-time code shown in the desktop app under `Settings → Network`. The code expires after a few minutes and works once.
- **Remote Access Settings**: Choose which network address the web server listens on, and whether other devices may sign in with the password (off by default).

### Changed
- **Remote Sign-in**: Other devices now sign in by pairing. Password sign-in from other devices is off by default, so devices that used the password before need to pair once after updating. The web sign-in screen explains which option is available.
- **Administrator Password**: It must be at least 8 characters long and cannot be `admin`. Until a password is set from the desktop app, the web interface stays disabled. Changing the password signs out every device.
- **Setup**: The password step can now be skipped; remote access stays disabled until a password is set in Settings.
- **Custom Network Names**: If you open YAVAM through your own DNS name instead of an IP address or the computer name, add that name to `serverAllowedHosts` in `config.json`.
- **Guest Mode**: Guests can no longer download raw files.
- **Enable / Disable**: A package is no longer overwritten or deleted when a copy already exists; the action is refused with a clear message instead.

### Fixed
- **Revoked Sessions**: A device whose session is revoked returns to the sign-in screen right away.
- **Notifications**: Toasts now appear above dialogs, and rejected uploads explain why.
- **Library Counts**: Per-library package counts now load in the web client.
- **Release Tags**: Stable releases are now tagged on the commit that was built.

### Security
- Hardened the remote-access server: request validation, sign-in rate limiting and session handling. Updating is recommended if you use remote access.

## [1.3.21] - 2026-11-06

### Changed
- **Uploads**: Uploading through the web interface now accepts only package files and rejects a package that already exists in the target library instead of overwriting it.

### Fixed
- **Web Client Version**: The web client no longer shows a made-up version number when the server's version cannot be read; it now says the version is unknown.

### Security
- Hardened the remote-access server and its authentication. Updating is recommended if you use remote access.

## [1.3.20] - 2026-07-01

### Added
- **Update Channels**: A new **Stable / Unstable** selector under `Settings → Application → Updates`. Stay on tested **Stable** releases, or opt into **Unstable** to preview weekly in-development builds early. Switching back to Stable is always available, and your data is preserved either way.
- **Manual Update Check**: A "Check now" button in the Updates section lets you check your selected channel on demand instead of waiting for the startup check.

### Changed
- **Deletion**: Improved package deletion behaviour for more reliable and predictable results.
- **Release Pipeline**: Reworked the release process around the new Stable and Unstable channels. See [docs/RELEASING.md](docs/RELEASING.md).

## [1.3.19] - 2026-05-14

### Added
- **Image Carousel**: Clicking the main thumbnail or any image in the "Contents" tab now opens a full-screen, navigable gallery of all images inside the package. (Issue #27)
- **Dependency Context Menu**: You can now right-click any dependency in the Right Sidebar to quickly open the action menu (Enable/Disable, Resolve, Delete) without losing your place. (Issue #29)
- **Keyboard Shortcuts**: Pressing `CTRL+C` while a package is selected will now copy its physical file path directly to your system clipboard. (Issue #35)

### Fixed
- **Bulk Toggle**: Fixed an issue where toggling multiple packages would not work properly.
- **App Restarts**: Fixed an issue where restarting the application (e.g., during a self-update or factory reset) would cause it to hang or fail to open.
- **Bulk Deletion**: Deleting multiple packages at once is now much more reliable. If a single file fails to delete, the rest will continue processing, and you'll receive granular feedback instead of a generic error.
- **File Deletion**: Fixed a bug where deleting a package could fail if its file extension was manually toggled outside the app (e.g., from `.var` to `.var.disabled`) since the last scan.

### Changed
- **Internal Analysis**: Expanded the backend data models to explicitly track "Orphaned" and "Exact Duplicate" packages, laying the foundation for the upcoming Library Optimization engine.

## [1.3.18] - 2026-05-09

### Fixed
- **CRITICAL**: Fixed package toggle crashes (panic on backend, UI freeze on web). The backend now safely handles missing "disable" arguments and prevents recursive mutex locking.

## [1.3.17] - 2026-05-08
This update aims to be friendlier towards slow hard drives by splitting the scan into 3 distinct phases, improving the initial loading time and allowing the user to interact with the application while the scan is in progress.

I personally have a dying hard drive with thousands of files, it's VERY slow and having to wait for a full scan to complete before being able to do anything is a pain. 

### Fixed
- **Library Switching**: Clean stop between library selections now works properly even in web clients.
- **Library Switching**: Packages from previous libraries will no longer appear after switching libraries from an unfinished scan process.
- **Privacy Settings**: Resolved a race condition where privacy mode and blur settings were not applying properly upon application launch.
- **Network Settings**: Improved server initialization logic. The "Start Server" button now correctly triggers the server process independently instead of incorrectly manipulating the "Run on Startup" preference toggle.
### Added
- **Scan Optimization (Issue #34)**: Replaced the monolithic up-front zip scan with a three-phase pipeline:
  - **Light Pass**: Filesystem walk only — package cards appear as animated skeletons within seconds of opening a library. No `.var` files are opened in this phase.
  - **Hard Pass**: Prioritized zip scan — packages on the current page are always processed first. Navigating to a new page or clicking an unscanned card immediately reprioritizes that work in the queue. Thumbnails appear as each package finishes.
  - **Link Pass**: Dependency resolution, duplicate detection, and orphan analysis run after all packages are scanned. Results (missing deps, obsolete, duplicate flags) are streamed back per-package via a `package:analyzed` event.
- **Thumbnail Cache**: Package cover images are now cached to `%AppData%/YAVAM/thumbnails/`. On subsequent library opens, thumbnails are served from cache, completely skipping the zip open for that step. Cache keys include file modification time and size, so updated packages invalidate automatically.
- **Stacked Progress Bar**: The existing single progress bar is replaced with three stacked strips — one per scan phase (blue = Discovering, amber = Scanning, green = Analysing). Each strip shows its own package count and fills independently.
- **Settings — Thumbnail Cache**: New "Thumbnail Cache" section in Application settings shows current cache size and provides a "Clear Cache" button.
- **Extensible `DependencyResolver` interface** (`pkg/services/library/dependency_resolver.go`): The Link Pass accepts a slice of resolvers tried in order. `LocalResolver` (current library) is the default. Future `MultiLibraryResolver` and `OnlineResolver` implementations can be plugged in without changing the scan orchestrator.

### Changed
- **Search Bar**: Search no longer filters in real-time while typing. Results are applied on Enter (desktop) or the search button (mobile). This prevents the package grid from jumping mid-scan as the user types. Escape clears the search.
- **Backend Analysis**: Dependency/duplicate/orphan analysis (`analyzePackages`) moved from the frontend to the Go backend (`LinkPass` in `pkg/services/library/analysis.go`). The frontend now listens for `package:analyzed` events instead of running a full graph traversal in the browser.
- **Scan Events**: New `package:discovered` (Light Pass) and `package:analyzed` (Link Pass) events join the existing `package:scanned`. The `scan:progress` event is replaced by `scan:stage` which carries the active phase name, current count, total, and done flag.

## [1.3.16] - 2026-04-29

### Fixed
- **CRITICAL**: Fixed "Setup Required" screen persisting in web mode even after completing setup. The `/api/config` endpoint now correctly reports `setupDone` status.
- **CRITICAL**: Resolved a server deadlock during startup caused by recursive mutex locking.
- **Web Client**: Fixed the "Waiting for Host Configuration" false positive by ensuring the server returns the actual persisted libraries from configuration instead of a stale internal cache.

### Changed
- **Server**: Allowed the HTTP server to start even if no libraries are configured, enabling remote clients to access settings and the dashboard immediately.
- **Configuration**: Refactored `IsConfigured` logic to only require setup completion, decoupled from library counts.
- **Architecture**: Eliminated redundant internal library cache in the server to ensure consistency with the master configuration.

## [1.3.15] - 2026-04-27

### Added
- **Categorization**: Support for `Sound`, `Image`, `SubScene`, `PluginPreset`, `Pose`, and `Blueprint` packages.
- **Setup Wizard**: First-time onboarding wizard now correctly triggers on fresh installs. The wizard guides new users through selecting a library folder, setting a password, and configuring remote access.

### Fixed
- **CRITICAL**: Fixed Setup Wizard never appearing on first launch. `manager.FinishSetup()` was writing a stale marker file instead of persisting `setupDone: true` to `config.json`, causing the wizard to display on every subsequent launch.
- **Setup Wizard**: Fixed `IsConfigured()` reading a now-removed `.setup_complete` marker file. It now correctly delegates to the config service.
- **Setup Wizard**: Fixed `needsSetup` state never being hydrated from the backend config, causing the wizard to be silently skipped even on a fresh install.
- **Setup Wizard**: Fixed the `EmptyState` component being orphaned from the render tree after a prior refactor, preventing the wizard from displaying even when `needsSetup` was `true`.

### Changed
- **Categorization**: `Script` category renamed to `Plugin` to align with the VaM Hub standard taxonomy.
- **Setup Wizard**: Wizard is now enforced as Desktop (Wails) only. Web clients that encounter `setupDone: false` receive a clear "Setup Required — complete on the host machine" message instead of the setup form.
- **Migration**: Existing users with configured libraries but `setupDone: false` are now silently migrated on first launch. Prevents a disruptive wizard prompt appearing after an update for long-time users.

### Refactored
- **Categorization**: Complete overhaul of the categorization pipeline (#17). Extracted scattered `if/else` logic into a clean, declarative rule table (`categories.go`) acting as a single source of truth.
- **Categorization**: Introduced a secondary classification pass reading `meta.json`'s `contentList` to properly tag data-only zip entries (textures, audio).
- **Dependency UI**: Abstracted dependency visualization into highly reusable `DependencyGroup` and `DependencyRow` components to enforce DRY principles (#26).
- **Core Logic**: Moved complex dependency resolution and size calculation logic out of the UI and into a centralized `getDependencySummary` domain utility (#26).
- **Formatting**: Replaced all inline `Math.pow` file size calculations globally with a centralized `formatBytes` utility (#26).

## [1.3.12] - 2026-01-26

### Fixed
-   **CRITICAL:** Fixed "What's New" modal not appearing after updates. The application now correctly persists the `LastSeenVersion` to `config.json` instead of volatile local storage, ensuring the changelog is shown exactly once per version update.
-   **CRITICAL:** Fixed Infinite Login Loop caused by recursive `logout` triggers.
-   **CRITICAL:** Fixed Login Race Condition using explicit token passing.
-   **CRITICAL:** Fixed "Ghost Fix" log spam in public access checks.
-   **CRITICAL:** Fixed "Contents" tab failing to load on Web Clients due to missing Authorization header (`401 Unauthorized`).

-   **Robustness:** Implemented In-Memory Token Caching to eliminate I/O race conditions for all API calls immediately after login.
-   **System Tray**: Fixed "Run in Background" toggle not persisting or affecting the application's close behavior. It now correctly synchronizes user preference with the backend.
-   **Thumbnails**: Refactored thumbnail detection to use the "Sibling File" rule (Suggested by gicstin/VPM), ensuring robust detection across all folder structures (#25).
    -   Implemented **Category-Weighted Sibling Rule** (Scenes > Looks > Clothing > Assets).
    -   Added **Alphabetical Tie-Breaker**: When priorities are equal, the first file alphabetically wins (Visual Consistency).
    -   Added **Texture Filter**: Explicitly ignores images in `/textures/` or `/assets/` unless they have a direct content sibling.
- **Library UX**: Fixed a race condition in the "Right Sidebar" where rapidly selecting packages would display the contents of a previously clicked package (stale data). The sidebar now reliably shows the currently selected package's content.
- **Web Client**: Updated fallback version display to v1.3.11.
- **Performance**: Optimized `CardGrid` and `PackageCard` to reduce memory usage by 50% and eliminate UI stutter.
    - Removed expensive "Layout" animations (Framer Motion) that caused reflows on every filter change.
    - Optimized `State Duplication` in thumbnail handling to reduce Garbage Collection pressure.
    - Page transitions are now faster and consume less RAM (No double-buffering of pages).
    - **Suspend Mode**: Implemented intelligent resource management. When minimizing to the System Tray, the application unmounts the UI layer, releasing ~500MB+ of RAM/VRAM while keeping the backend active. Restoring the window instantly recovers the state.

## [1.3.10] - 2026-01-20

### Added
- **Sidebar**: Added a search/filter button to the "Creators" section header. It expands into an input field to quickly find specific creators and collapses when focus is lost.
- **UX**: Added "Random Package" keybind (Default: `R`). Selects a random package from the current filtered view and opens the Details Panel. (Does not auto-scroll for performance).
- **UX**: Added Friendly Error Banner for library access failures (e.g. "Access Denied" or missing folders).
- **UX**: Added visual indentation and hierarchy indicators to the Dependency List in the Right Sidebar to clearly distinguish direct vs. nested dependencies.
- **UX**: Decoupled "Locate Package" from strict file path matching. It now intelligently falls back to Package ID (`Creator.Name.Version`) lookup, enabling seamless navigation to the same package across different libraries.
- **Dependency Management**: Implemented **Recursive Installer**. The Install Modal now intelligently resolves and lists all missing dependencies, allowing one-click installation of complex packages.
- **Dependency Management**: Added **Cascade Delete** support. When deleting a package, the system now analyzes and offers to purge orphaned dependencies that are no longer used by any other package.
- **Dependency Management**: Added **Reverse Dependency Lookup** ("Used By"). You can now inspect a package to see exactly which Scenes or Presets depend on it.
- **Dependency Management**: Implemented **Fuzzy Package Lookup**. The system can now locate packages even if the version number varies slightly (e.g. mapping `v1` to `v1.0`), significantly improving "Missing" status accuracy.

### Changed
- **Status Colors**: Changed "Root" package status color from Blue (System) to Indigo to clarify distinction from system files.
- **Status Priority**: Prioritized status checks to ensure disabled packages are explicitly marked `DISABLED` (Gray) rather than `OBSOLETE` (Yellow) or `DUPLICATE` (Purple).
- **Duplicate Logic**: Distinguish "Older Version" (Yellow/Obsolete) from "Redundant Copy" (Purple/Duplicate) to reduce false positives.

### Fixed
#### UX & Interface
- **Library Navigation**: "View Library" button in Install Modal now correctly triggers a library switch and re-scan.
- **Navigation**: Fixed "Locate Package" requiring double-clicks when switching pages. It now correctly auto-scrolls to the target immediately after the page transition.
- **Filters**: Clicking the active "Creator" filter pill in the Details Panel now toggles the filter off (Reset).
- **Selection**: Fixed `CTRL+A` (Select All) not visually highlighting "Corrupt" packages.
- **Animation**: Fixed "Locate Package" animation to restart reliably on rapid clicks (spam-proofing) and handle interruptions correctly.
- **UX**: Improved Install Feedback. Upload and Install modals now show a summary screen (Installed/Skipped/Failed) instead of closing immediately.
- **UX**: Upload Modal now automatically refreshes the library view upon successful completion.
- **UX**: Suppressed intrusive "Located Package" status (Success/Info) toasts when clicking dependencies. Toasts now only appear if the target package cannot be found (Error).
- **UX**: Implemented a "Title Glow" animation in the Right Sidebar when the selected package is off-screen.

#### Core Logic & Status
- **Web Client**: Fixed "Unauthorized" error when engaging in package actions (Toggle/Delete) by ensuring the authorization token is correctly attached to API requests.
- **Web Client**: Fixed "Storage Unavailable" error in Upload Modal by protecting disk space & collision checks with authentication.
- **Web Client**: Fixed missing file size display in Upload Modal for empty or special files.
- **Desktop Client**: Fixed "0 B" file size display in Upload Queue by implementing a backend bridge to retrieve file metadata for dragged files.
- **Security**: Hardened Desktop file system bindings to enforce strict path validation, matching Web Client security rules.
- **Web Client**: Fixed "Infinite Scanning" spinner on mobile/web clients by ensuring the server broadcasts the `scan:complete` event upon finish.
- **Dependencies**: Fixed "Incomplete" dependency list in the Details Panel by unifying recursive logic with the Install Modal.
- **Dependencies**: Fixed "False Missing" status by automatically masking internal warnings (Mismatch/Root) as Valid (Green) if the package exists.
- **Dependencies**: Fixed discrepancy where valid dependencies appeared as "Missing" due to dot-notation or implicit `.latest` references.
- **Duplicate Logic**: Resolved duplicate detection on Windows by enforcing strict lower-case path normalization.
- **Selection**: Fixed "Grid Selection Mismatch" / Jitter. Enforced deterministic sorting (tie-breaking by filePath) to prevent packages from changing positions during re-renders, ensuring clicks always land on the correct item.
- **Keybinds**: Fixed `DELETE` keybind. It now correctly triggers the delete action (with multi-selection support) instead of being blocked by the details panel logic.

## [1.3.2] - 2026-01-15

### Added
- **Library**: Added "Corrupt" package detection. Invalid/Corrupt `.var` files are now flagged with a red overlay and excluded from standard status counts.
- **Library**: Added "Corrupt" filter to Sidebar.
- **Library**: Added "Include Dependencies" toggle to Install Modal. Recursively resolves and installs required packages (supports loose & exact version matching).
- **Refactor**: Standardized Sidebar context menu logic for better consistency and maintainability.
- **Docs**: Added PlantUML architecture diagrams (`docs/diagrams/`) for system overview, auth flow, and scan logic.

### Fixed
- **UI**: Dashboard now auto-scrolls to top when switching pages (#20).
- **Web**: Fixed file downloads having `.zip` appended to the filename on some browsers (#7).

## [1.3.1] - 2026-01-15

### Added
- **Stability**: Implemented Global Error Boundary to catch crashes and offer "Factory Reset" recovery.
- **Maintenance**: Added comprehensive "Factory Reset" logic (Bootstrapped Restart + Full AppData Wipe).
- **Keybinds**: Implemented Centralized Keybind System.
    - Added `CTRL+F` (Search), `TAB` (Sidebar), `CTRL+,` (Settings), `CTRL+A` (Select All).
    - Added `KeybindsTab` in Settings (Read-Only list of shortcuts).
    - Added `Shift+Left/Right` to switch pages instantly.
- **Testing**: Added Frontend Unit Testing infrastructure (`vitest` + `react-testing-library`).
- **Dev**: Added `npm test` script.
- **Testing**: Added unit tests for dependency analysis (`packageDependencyAnalysis.test.ts`) to ensure accurate version resolution.

### Changed
- **Privacy**: 'V' hotkey now directly toggles "Blur Thumbnails" setting instead of a temporary view state.
- **Privacy**: "Hide Metadata" and "Hide Creator Names" settings are now conditional on "Blur Thumbnails" being active.
- **Security**: Restricted "Export/Import Settings" features to Desktop clients only (hidden on Web).
- **Parsing**: `parser.go` now explicitly prioritizes Scene thumbnails over Preset thumbnails to fix nondeterministic results.
- **Parsing**: Added `20MB` limit to thumbnail extraction to prevent Zip Bomb attacks.

### Fixed
- **Critical**: Updater failed to restart application due to `.old` file renaming (App now detects and switches to new binary).
- **Crash**: Fixed "Recursive Zip" crash when exporting backups to the YAVAM folder.
- **Crash**: Fixed "Rendered fewer hooks" crash in Dashboard initialization.
- **Factory Reset**: Fixed "Resurrection Bug" where local storage would restore libraries after a wipe.
- **Factory Reset**: Fixed file locking issues preventing clean data wipe (implemented detached process restart).
- **Keybinds**: 'V' (Privacy Mode) no longer toggles configuration settings, only the temporary view state.
- **Persistence**: Fixed `gridSize` and `authPollInterval` resetting on restart due to missing `localStorage` sync.
- **Persistence**: Fixed React Strict Mode double-mount causing settings to revert to defaults.
- **Types**: Fixed TypeScript errors in `Dashboard.tsx` and `setup.ts`.

## [1.3.0] - 2026-01-14

### Added
- **User Interface**: Redesigned settings into a unified, tabbed dialog (Application, Privacy, Network, Security).
- **Setup Wizard**: Enhanced 3-step setup (Library, Password, Network) with "Run on Startup" option.
- **Privacy Controls**: Added "Hide Metadata" (Invisible text) and "Hide Creator Names" for privacy, plus Blur Intensity slider.
- **Backup & Restore**: Added comprehensive system to Export/Import application settings (zipped `AppData`) with Zip Slip protection.
- **What's New**: Added a "What's New" modal that automatically displays this changelog after an update (persistent version tracking).
- **Session Management**: Added "Active Devices" list to Settings, allowing revocation of specific sessions.
- **Authentication**: Implemented industry-standard "Challenge-Response" authentication.
- **Configuration**: Added "Auth Polling Interval" setting (Network Tab), allowing custom revocation check frequency (5s-60s).
- **Web Security**: Restricted access to sensitive settings (Network, Security, Keybinds) for web clients ("Guest" mode).
- **Testing**: Added comprehensive unit tests for `LibraryService`, `pkg/manager`, and Zip utilities.
- **Session Persistence**: Active sessions are now persisted to disk (`auth_config.json`) and restored on restart, preventing logout loops.
- **Keybinds**: Restored the "Keybinds" tab and functionality, allowing users to rebind the "Toggle Privacy" shortcut.

### Changed
- **Domain Logic**: Refined Thumbnail Extraction to prioritize **Scene** images over Presets to reduce ambiguity.
- **Domain Logic**: Expanded `.vap` detection to correctly identify content in `StartingAssets` (Clothing, Hair) folders.
- **Breaking Change**: Removed `VamPath` (Main Library) concept from backend. Server now treats all libraries equally.
- **Breaking Change**: API endpoints (`/api/packages`, `/api/scan/collisions`, etc.) now **strictly require** a `path` parameter.
- **Architecture**: Decoupled `Manager` into `LibraryService`, `SystemService`, and `ConfigService`.
- **Compliance**: Removed all hardcoded references to "AddonPackages" logic to support arbitrary library folders.
- **Refactor**: Updated `pkg/manager` to use `pkg/fs` for all filesystem interactions.
- **Refactor**: Reorganized frontend source into a Feature-based Architecture.
- **Refactor**: Migrated `LastSeenVersion` from `localStorage` to `config.json` for reliable persistence across backups.
- **UI Consistency**: Standardized Button components and moved Backup controls to the Security Tab. Fixed "Blur Strength" slider layout.
- **Branding**: Renamed Go module and internal references from `varmanager` to `yavam`.
- **Animations**: Implemented "Cascading" entrance animations for settings tabs for a smoother / premium feel.
- **Dependencies**: Updated `AnimatePresence` logic to support collapsible tabs on mobile.

### Fixed
- **Setup Crash**: Fixed "Path not found" error during initial setup (missing directory creation).
- **Settings Layout**: Fixed modal size jumping and stability issues.
- **Duplicates**: Fixed duplicate file uploads on drag-and-drop.
- **Ghost Library**: Fixed an issue where clearing the library list would cause scanning of the installation directory.
- **Access Denied**: Resolved access errors by implementing strict, thread-safe path validation in the server.
- **Login Redirect**: Fixed issue where successful login via modal would not redirect to the dashboard.
- **Modal Layout**: Fixed modal title crowding by moving titles to top-left and increasing spacing from the close button.
- **Factory Reset**: Fixed "Reset Database" confirmation not appearing (implemented generic confirmation handler).
- **Z-Index**: Fixed confirmation modals appearing behind the settings menu.
- **Linting**: Resolved unused variable warnings in Settings and Dashboard components.
- **Open App Data**: Fixed the button logic to explicitly enter the directory instead of just selecting it in the parent folder.
- **Merge**: Fixed duplicates not being moved to library root on Web Clients.
- **Upload**: Fixed file list persisting in Upload Modal when reopened.
- **Restore**: Fixed application crash when restoring backup settings.
- **Start-up**: Fixed "What's New" modal not appearing after an update by implementing reliable version tracking in local storage.
- **Self-Update**: Fixed critical race condition where the application would fail to restart after an update (Old process blocking new process).
- **Scanning**: Fixed a race condition where packages from a previous library scan could infiltrate the current view.


### Security
- **Hardening**: Added Ed25519 Digital Signatures (SHA256) to Auto-Updater.
- **Process Safety**: Reverted unsafe `cmd /c` process spawning on Windows, replacing it with `SysProcAttr` for secure and reliable process detachment.
- **DoS Protection**: Patched a potential Zip Bomb vulnerability in the package parser by enforcing strict read limits (Memory Safety).
- **Authentication**: Passwords are never transmitted over the network (Challenge-Response).
- **Protection**: Added sliding-window rate limiting (5 attempts/min) to login endpoints.
- **Critical**: Removed dependencies on `powershell.exe` and `cmd.exe` to prevent Command Injection.
- **Critical**: Strict `PathValidator` and binding internal server to `127.0.0.1` to prevent Local Network exploits.

## [v1.2.17] - 2026-01-12

### Added
- **Sequential Web Uploads**: Refactored web client uploads to process files one-by-one, preventing timeouts and providing real-time progress.
- **Collision Detection**: Added instant visual feedback for duplicate files in the upload modal (yellow highlighting).
- **Web Client Crash Protection**: Added null checks for package scanning to prevent "property of null" errors.
- **Disk Space Check**: Uploads now verify available disk space before starting.
- **Creator Filter**: Clicking the creator name in the details panel now filters the dashboard by that creator. Click again to reset.

### Fixed
- **Library Persistence**: Web clients now remember the last selected library after a page reload.
- **Web Install Progress**: Fixed the progress bar not updating during web client installs (restored SSE listener).
- **Pagination Reset**: Refreshing the library view no longer resets the page number to 1.
- **File Drop Error**: Fixed a crash on Desktop when dropping a file onto itself.
- **"Failed to Fetch"**: Suppressed spurious error toast when cancelling scans during library switching.
- **Access Denied**: Resolved "Access denied" errors for content loading by implementing strict, thread-safe path validation in the server.
- **Login Redirect**: Fixed an issue where successful login via the modal would not redirect to the dashboard.
- **De-authorization**: Fixed missing notification/logout when a session is revoked by the admin.

### Security
- **Strict Path Validation**: Refactored all file access endpoints to use a centralized `IsPathAllowed` check, preventing unauthorized access even with valid tokens if the path is outside allowed libraries.

