# Design: Discover and missing dependencies

> **Status:** Built for 1.4, marked as beta.
> **Roadmap:** [VaM Hub integration + Discover + Cleanup](../roadmap/hub-cleanup.md) ·
> **Hub HTTP surface:** [vam-hub-api.md](vam-hub-api.md).

Opening, picking and the keys come from hooks that the library uses too
(`useListSelection`, `useListKeybinds`). `useOnlineSelection` adds what is different
online: only one page of the list is known, so walking past its end loads the next page
first, and packages picked on earlier pages are remembered.

Discover is the library screen pointed at the VaM Hub: the same grid, search bar, side
panel and pocket, for packages that are not here yet. *Find missing* uses the same
sources for the dependencies of one package.

## Consent

YAVAM contacts the Hub only after someone at the computer turns it on, in Discover, in
*Find missing* or under **Settings → Privacy**. The choice is `onlineEnabled` in
`config.json`, off by default, and is checked in `pkg/manager/online.go` for every call,
not in the interface. Other devices use it while it is on and cannot turn it on.

What leaves the computer:

- searches, and the names of packages that are looked up;
- a request for the public package list, at most once a day. Missing packages and updates
  are worked out from it locally. Only the names that this finds are then looked up, because
  the list still names packages that were taken down;
- about once a day, the names and versions of library packages that the list names, or that
  were seen on the Hub before, to find out [which were taken down](taken-down.md). Packages
  the Hub does not know from its own list are never named, and nothing says that they belong
  to one library;
- pictures. Each device loads them straight from the Hub's picture server, without a
  referrer, so that server sees the address of the device.

Requests carry a generic user agent and nothing that identifies YAVAM or the user.

## Parts

| Package | Role |
|---|---|
| `pkg/hub` | HTTP client, package list, caches, downloads. Knows nothing about libraries. |
| `pkg/services/discover` | Combines the Hub's answers with what the libraries hold. |
| `pkg/services/actions` | The one planner for bulk actions. Online packages are *offers* in its catalogue. |
| `pkg/manager/online.go` | Consent, the viewer's rights, and download jobs. |
| `frontend/src/features/discover` | Screen, side panel, *Find missing*. |

There is one search engine. Discover shows the library's bar (`TermBar`) and its query is
the same text with the same terms; `onlineQuery.ts` only translates it for the backend.
The pills above the grid, the filter panel and the categories in the menu write terms into
that query, so they all combine.

| Term | Meaning online |
|---|---|
| `status:needed`, `status:update` | *Missing here* and *updates*, the two lists made on this computer. |
| `price:` | `free`, `paid` or `early-access`. It works in the library too, from the license. |
| `type:` | Any number of categories. The Hub takes them as one list with commas and no spaces. |
| `creator:`, `tag:` | The Hub takes one of each, so the last one picked stays. The same goes for `price:`. |
| `-` before a term or word | Left out. The Hub cannot search that way, so it is removed from its answers and a page can hold fewer packages than usual. |

Words are sent after a pause in typing, and terms when they are complete.

Answers are kept in memory: the package list for a day, lookups and pages for an hour,
searches for five minutes. At most four requests run at once. After a failure YAVAM waits
ten seconds before it asks for the package list again, unless *Try again* is pressed.

## What a card says

Only the first that applies is shown.

| Label | Meaning |
|---|---|
| Downloading | A running job still has to get it. |
| Update | An older version is in a library. |
| Installed | This version or a newer one is in a library. |
| Paid, Early access | The price on its page. *External* is added when the Hub does not hand out the file. |
| Missing here | A package of the open library needs it. |
| External | Free, but only its creator's page has the file. |

The price and the place of the file are separate facts: some packages marked as paid are
offered by the Hub, and some free ones are not.

**Missing here** and **updates** above the grid are lists made locally for the open
library. A version that was taken down is skipped, and an older one that still exists takes its
place. The package list holds only names, so a price or category filter on them looks up
the files or pages of the listed packages, and remembers the answers. They are sorted by
how many packages need them, or by name.

## Installing

Installing opens the [action window](pocket-system.md) with the package as an offer
(`hub:<id>`). The planner adds the dependencies, prefers copies in other libraries over
downloads, and downloads only what the Hub offers. An older version stays; Cleanup can
remove it afterwards.

A download

- accepts only HTTPS addresses of the Hub and its download servers, also after a redirect;
- is written to a temporary file in the library and gets its name when it is complete;
- must arrive complete and be a readable package, otherwise it is discarded;
- never overwrites a package. An unreadable file in its place goes to the Recycle Bin
  after the new one is complete.

## Find missing

1. The other libraries are searched. Nothing is sent.
2. **Look online** asks the Hub for what is left. If looking online is off, the button says
   that it turns it on.
3. Everything that can be had is ticked. **Get** plans the installation with the
   dependencies of those packages and starts it at once, because the list was just
   confirmed.

When the exact version does not exist, another one is offered and labelled, by the same
fallback the library uses for its dependencies.

## Not included

- Paying, signing in to the Hub, ratings and comments. The package's page opens in the
  browser for those.
- Other sources than the Hub.
