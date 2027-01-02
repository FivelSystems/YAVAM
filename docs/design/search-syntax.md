# Design: Tokenised search syntax

> **Status:** Implemented, except for the operator `^`.
> **Roadmap:** [Smart search](../roadmap/search.md).

The smart searchbar parses a space-separated list of tokens. Combining rule:
**different token types are AND-ed; multiple tokens of the same type are OR-ed.**

## Operators

```
token              → AND (must match)
+token             → OR  (at least one of the +group must match)
-token             → NOT (exclude)
```

## Token types

```
status:enabled     status:disabled  status:missing  status:corrupt
status:standalone  status:unused   status:obsolete  status:duplicate
status:taken-down
creator:acidbubbles
type:scene
price:free         price:paid       price:early-access
library:archive
tag:dress
license:cc-by      license:pc       license:pc-ea
rating:>=4         rating:<=2       rating:3
favorite:true
size:>500mb        size:10mb..100mb
```

- `library:` matches the shown name of a library and is useful when several are shown
  together.
- `size:` supports a single bound (`size:>100mb`) or a range (`size:10mb..500mb`).
- `rating:` supports a single bound (`rating:>=4`, `rating:<3`) or an exact
  value (`rating:5`). The stars of the filter panel pick the exact form
  (`rating:N`); "3 or more" and "4 or more" are beside them. Ratings are version-agnostic (keyed by family)
  and stored in `user_metadata`; an unrated package counts as `rating:0`.
- The two dependency-relationship axes are orthogonal and both backed today:
  `status:standalone` = the package declares **no dependencies**;
  `status:unused` = **no package and none of the user's own files needs it**, in any
  library (enable-agnostic — a disabled package still counts as existing). It gives no
  answer while something is unread ([own files](own-files.md)). `status:removable` is its
  older spelling and keeps working.
- `status:taken-down` (also `status:archived`) = the VaM Hub had this version and has neither
  it nor a newer one now. It gives no answer while that is unknown
  ([taken down](taken-down.md)).

## Suggestions

- After `field:`, every fixed value is listed. Fields that can have hundreds of values
  (creator, tag) show the best eight.
- A plain word looks through the values of all fields, by value, by the name in the filter
  panel and by older spellings. Up to three words are read as one name ("taken down").
- What starts with the typed text comes first, then starts of later words, then the rest.
- **Enter** or **Space** after half a value (`status:tak`) takes the first suggestion, which is
  highlighted. Values that can be made up, such as sizes, are left as typed, and so are
  creators and tags on the VaM Hub, because not all of them are known.
- **Space** opens quotes when a known value goes on after it (`library:My` → `library:"My `).

Tests go through the list of fields, so a new field or value is covered without adding one.

## One list of fields

`frontend/src/utils/search/fields.ts` describes every field once: its title, hint, values, how
it is compared, and whether the VaM Hub can be searched by it too. The parser, the matcher, the
suggestions and the filter panels of the library and of Discover are all built from this list.
A new field is one new entry; a test checks for every entry that it can be typed, is suggested,
can be pressed in the panel, and, if it is marked for it, reaches the VaM Hub.

A section without any package is left out of the panel unless it is in use.

## Examples

```
creator:callimohu type:scene                      → both must match (AND)
creator:callimohu +creator:picovam -status:corrupt → either creator, not corrupt
tag:dress +tag:clothing license:cc-by             → dress OR clothing, AND cc-by
favorite:true rating:>=3                          → favourite AND rated 3+
```

## Free-text words

A bareword with no `field:` prefix is free text, matched as a substring against
the package name, package title, and creator. Multiple free-text words are AND-ed
(a search box is expected to treat `red dress` as "both", not "either").

Free-text words always sort to the **end** of the query, after the field tokens,
and are grouped together regardless of typing order:

```
type:scene red creator:shaper dress → type:scene creator:shaper red dress
```

## Structured tokens vs. plain text (chips)

The searchbar is a hybrid, not an all-chips box:

- **`field:value` tokens become chips.** Completing a structured token — by
  Space after `creator:shaper`, Enter, or picking it from autocomplete — lifts it
  out of the input into a removable chip.
- **Plain text stays in the input.** Barewords are never chipped; they remain
  editable text at the end of the bar and filter live as typed, like a normal
  search field. (They still sort after the field tokens in the serialised query.)

Backspace on an empty input removes the last chip.

## The filter panel composes the same query

The panel below the search bar is not a parallel filter system: pressing a value toggles its
token in the one query the search bar owns. A value reads as active when its token is present,
and values of one field add up (two creators OR together, matching the same-field rule).
Whatever the panel highlights is visible as chips in the bar and vice versa.

## Autocomplete

The searchbar suggests as you type. A bareword offers field completions
(`cr` → `creator:`) and **value matches for creators, categories and tags** —
typing `shap` surfaces `creator:shaper`, `scen` surfaces `type:scene`, `dress`
surfaces `tag:dress` — so a field prefix is never required to reach a value.
After a `field:` prefix, only that field's values are suggested.

**Nothing is preselected.** No suggestion is highlighted by default, so pressing
Enter or Space keeps the word as plain text; a `creator:`/`type:`/`tag:` filter is
applied only when the user deliberately arrows to a suggestion or clicks it. A
normal text search is therefore never hijacked into a tag filter by accident.
Tags are the lowest-priority value pool.

## Future operators (not yet implemented)

`^` (intersect) — a binary set operator that keeps only packages present on **both**
sides, matched by package identity (`creator.name.version`) rather than by row:

```
library:first_library ^ library:second_library   → packages in both libraries
```

Unlike `+`/`-`, which test one row, `^` groups matches by identity across its two
operands and returns the overlap — the natural way to surface the same package
installed in more than one library. It generalises to any field but only pays off
where an identity can appear on both sides. It depends on the `library:` token,
which itself waits on the scan/validation rework that switching libraries needs.

## License matching

`license:` compares the package's declared `licenseType` after normalising it:
lower-cased, whitespace replaced by `-` (`CC BY-SA` → `cc-by-sa`, `PC EA` →
`pc-ea`). The match is **exact**: `license:cc-by` does not match `CC BY-SA`,
`CC BY-NC` or any other variant, because each license grants different rights
and the filter is a safeguarding signal. To cover several, OR them
(`license:cc-by +license:cc-by-sa`). A package with no declared license
matches `license:unspecified`.

## Not-yet-backed tokens

`status:hidden` and `status:visible` wait on the dependency-visibility mode. Until then they
are unknown values, which match no package.
`status:standalone`, `status:unused`, `rating:`, `favorite:`, and `license:`
are backed and filter live. Ratings/favourites are joined onto each package from the
`user_metadata` store (keyed by family) on the cache-first read path; they are
written on desktop through the package right-click menu and the sidebar controls.

## Related: dependency-visibility mode

Which packages the grid shows is governed by a separate top-toolbar dropdown
(stored in `localStorage`, a per-client preference — not a search token):

| Mode | Label | Behaviour |
|---|---|---|
| `auto` | `Packages (auto)` | **Default.** Standalone only; auto-expands to all packages while the searchbar has input or any filter is active, then reverts. |
| `packages` | `Packages` | Always standalone only; never auto-expands. |
| `all` | `All packages` | Always everything, including dependencies. |

When `auto` has auto-expanded, the label reads `Packages (auto) — expanded` so the
user knows why more rows appeared. A deliberate switch to `packages` or `all` is
never overridden silently.
