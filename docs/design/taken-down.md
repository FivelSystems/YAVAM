# Design: Packages that were taken down

> **Status:** Built for 1.4.
> **Roadmap:** [VaM Hub integration + Discover + Cleanup](../roadmap/hub-cleanup.md) ·
> **Sources:** [discover.md](discover.md) · **Search:** [search-syntax.md](search-syntax.md).

A package can disappear from the VaM Hub. The copy in a library may then be the only one
its owner will ever have. YAVAM marks such packages and warns before the last copy goes.

## When a package counts as taken down

The Hub had exactly this version once, and now has neither it nor a newer one.

| Situation | Result |
|---|---|
| This version is there | Nothing |
| A newer version is there | An update, not taken down |
| Only older versions are there | Taken down, and the newest older version is named |
| The page is there, but the file is sold or kept elsewhere | Nothing |
| The Hub never had it | Nothing |
| The file is corrupt | Nothing, and it does not count as a copy either |
| The Hub did not answer about it | Unknown, and said so before deleting |

"Had it once" comes from two places: the Hub's public package list, which still names
packages that were taken down, and the table `online_sightings`, where YAVAM notes what it
saw and when. A package known only from the list has no date. It is described as "already
gone when YAVAM first looked", never with the day of the check.

## Checking

`pkg/services/takendown` checks in the background and keeps one answer for all libraries:

1. Take the package list, which is downloaded at most once a day.
2. Leave out packages that are neither in the list nor remembered, and those seen within
   the last 24 hours.
3. Ask for the exact versions of the rest, then for other versions of those not found.
4. Open the page of each one still missing.

An answer is used for 24 hours. After a failure the next attempt waits a minute. Packages
whose page gave no answer are asked about again after an hour. So a package that was taken
down today can stay unmarked until the next day. Cleanup does not rely on this answer: it
[asks again](cleanup.md) right before it deletes.

Nothing is checked while looking online is off. What this sends to the Hub is described
under [Consent](discover.md#consent).

## What the user sees

- The label **Taken down** on the card. If a more urgent label is shown, a small cloud
  beside the name takes its place.
- The filter `status:taken-down`, also typed as `status:archived`. Without an answer it
  shows no packages and says why: looking online is off, the check is running, or the Hub
  cannot be reached.
- A note in the details: the source, when it was last seen and which older version is left.
- In the last step before deleting, a red box for last copies, or one line if a copy stays
  in another library. Nothing is said earlier, so there is one warning and not three.

A copy is another healthy file of the same version in any library the device may open. If a
library was never read completely, the box says "maybe your last copy" and names it. If
there are libraries the device may not open, it speaks only of those it can open, and does
not reveal that others hold a copy.

## Limits

- The VaM Hub is the only source. The table stores a source for each sighting, so others can
  be added.
- A package that was published again under another name is not recognised.
- The Hub and its list decide what existed. A package taken down before both the list and
  YAVAM knew it has no label.
