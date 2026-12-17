# Recap

**Your seasons in the One Piece Card Game, round by round.**

Recap turns your Bandai TCG+ history into a season map, a breakdown of your results, and a card you can share. It runs in desktop Chrome and Firefox. You only need your existing TCG+ account.

## Install Recap

**[Download the latest ZIP](https://github.com/om3g4zell/OpTcg-IRL-stats/archive/refs/heads/main.zip)** · **[Chrome](#install-in-chrome)** · **[Firefox](#install-in-firefox)** · [Screenshots](#explore-your-season) · [Changelog](#changelog)

> [!IMPORTANT]
> **Recap can sync automatically when you visit TCG+ while signed in.** It reads your display name and uses your existing sign-in token to request results from Bandai. Results stay in your browser profile after sign-out. Use a separate profile for each player. [Read the privacy policy](PRIVACY.md).

GitHub generates the ZIP from the latest commit on the main branch. Extract it and open the folder containing `manifest.json`. No build tools are needed.

### Install in Chrome

Desktop Chrome 121 or newer

1. Paste `chrome://extensions` into the address bar and press **Enter**.
2. Turn on **Developer mode** in the upper right.
3. Click **Load unpacked** and select the **folder** containing `manifest.json`.

To update, extract the ZIP and copy the contents into the **same folder** you already loaded. Keep the same Chrome profile and extension. Click **Reload** on the Recap tile and reopen My stats. Uninstalling the extension clears its local storage. [Start your first sync →](#your-first-sync)

### Install in Firefox

Desktop Firefox 140 or newer

> [!NOTE]
> This build is unsigned. Firefox removes it on restart, so you’ll need to repeat these steps each time you reopen Firefox.

1. Paste `about:debugging#/runtime/this-firefox` into the address bar and press **Enter**.
2. Click **Load Temporary Add-on**.
3. Select the **file** named `manifest.json` in the extracted folder.

### Your first sync

Open or refresh [Bandai TCG+](https://www.bandai-tcg-plus.com/), sign in, and open **Recap** from the Extensions menu. If your results are more than 10 minutes old, visiting TCG+ starts a new sync. You can also choose **Sync now** after the cooldown.

## Explore your season

![A 2026 recap card showing a 104–54 record, a 65.8% win rate and three top finishes](docs/card.png)

- **My stats** shows every round. Filter by event type, review your finishes, or export a CSV.
- **Season story** maps your tournament stops and shows how your win rate changes from round to round. Use the arrow keys to move between chapters.
- **Share · PDF / PNG** creates a card for one season or all years. Choose Majors, Locals or both, edit the name and background, then download the card or copy the image.

![Season story showing 18 tournaments across nine cities in Canada and the United States](docs/story.png)

## Which events count?

The popup opens on **All years**. Choose a year to open its season story. In **My stats**, the combined record includes both categories after attendance and drop edits. The table and CSV reflect your filters. Expand the TCG+ counter to see exclusions. Event titles determine the category. The venue catalog supplies map locations.

**Sync now** and automatic sync read the event list and download match histories only for new events. They also fill missing registration counts from event details. Previously loaded results and opponent data stay in browser storage across restarts. Previously empty or unreadable histories stay flagged. Use **Force Full Sync** in My stats to reload all eligible events, including corrected or late results. Both buttons share the 10-minute cooldown.

Recap covers all available years of English and French One Piece Card Game events with at least one round played. The detailed views separate majors and locals. Each has its own record, win rate, highlights and card. Switch between **Majors** and **Locals** in the popup, My stats or the card editor. Season story covers majors first, then locals.

| Majors | Locals | Excluded |
| --- | --- | --- |
| Events with 64+ registrations (except side events), Regionals, Treasure Cups (including Treasure Cup side events), Store Championships, Extra Grand Battles (including Extra Regulation), Championship Finals, Last Chance Qualifiers, Flame-Flame Fruit Coliseum | Weekly store tournaments, release events, store-level cups and battles, pre-regionals, other side events | Online events, card game fests and world finals |

French One Piece titles identify the game ID for other entries within the same history.

A local appears only if the store reported its rounds to TCG+.

Byes appear in your round history and do not affect your record or win rate. An event without a verified location still counts toward your results. See [map coverage and credits](MAP-DATA.md).

## Head to head

My stats groups matches by the opponent’s Bandai member number. Two or more matches are required by default. Search by number or nickname and expand a player to see dates, tournaments, rounds and results. Majors + Locals combines both categories for the selected period. Byes, absent events and rounds after a drop are excluded. Matches without an identifiable opponent still count in your overall record. Opponent details stay out of CSV, PNG and PDF exports.

## Common questions

**I dropped early. How do I correct my record?**

In **My stats**, open the event’s **•••** menu, choose **Mark as dropped**, and select the last round you played. That round counts. Later rounds are excluded. Selecting the final round changes only your placement to DNF. CSV exports include both original and adjusted results.

**I registered but didn’t attend. Can I hide the event?**

Choose **Mark as dropped → Did not attend → Exclude event**. You can restore it under **Did not attend** at the bottom of My stats.

**Can I use my own image?**

Choose a JPG, PNG or WebP in the card editor. The image is cropped to 16:9 and included in your exported card. It stays on your device. Choose **Reset** or reload the editor to restore the original artwork.

## Changelog

### 1.10.5 — Non unbeaten doesn't count in Top 8/16/64

- Sides events don't count in top 8/16/64
- Store championships don't count in top 8/16/64

### 1.10.3 — 64 registrations included

- Eligible events with exactly 64 registrations now count as Majors. The threshold uses registrations, regardless of venue capacity.
- Saved results are reclassified when Recap opens. Side events remain local unless they are Treasure Cups.

### 1.10.2 — Tournament placement

- Placements show your rank and the number of registered players together, for example **15 / 230**. The CSV keeps both values in separate columns.

### 1.10.1 — Side event classification

- Side events stay in Locals even with 65 or more registrations. Treasure Cup side events remain under Majors → Treasure Cups regardless of size.
- Reopening Recap applies this rule to saved results without downloading rounds again.

### 1.10.0 — Registrations and large events

- My stats shows registrations and capacity under each event. CSV exports include both values.
- Eligible events with 65 or more registrations count as Majors. Named Majors keep their category. The venue capacity alone never promotes a local.
- The first sync after updating fills missing registration counts without reloading saved rounds. When the list and history lack a count, Recap requests the event details once and caches the result. A dash means the count is unavailable. Use Force Full Sync to refresh it.

### 1.9.1 — Major event categories

- Treasure Cup side events, including TREASURE CUP LILLE SIDE EVENT, now count under Treasure Cups. Other side events remain local.
- Store Championships have their own category under Majors.
- Previously saved results move to the correct category when you reopen Recap. The change preserves rounds, opponents, attendance and drop edits without a full sync.

### 1.9.0 — Incremental sync

- **Sync now** and automatic sync fetch the event list and download only new match histories. Cached rounds and head-to-head records survive browser restarts.
- **Force Full Sync** reloads every eligible event for late reports and corrections. My stats shows cached and downloaded counts.
- Added a permanent link to GitHub’s current ZIP. Removed the donation link and sponsorship configuration. Previously identified Instant Events remain eligible when Bandai omits the game ID.

### 1.8.1 — Fewer requests

- Removed experimental Top Cut tracking, profile lookups and background standings tabs. Opponent statistics use the existing match history.

### 1.8.0 — Head to head

- Grouped opponents by Bandai member number across nicknames and seasons. Search by name or number, choose a minimum match count and expand a player’s record to review individual rounds.
- Added combined Majors and Locals totals for each opponent. Byes, missed events and rounds after a drop are excluded.

### 1.4.0–1.7.0 — Top Cut experiment

These features were retired in 1.8.1.

- **1.7.0** tried profile and standings checks during sync.
- **1.6.0** separated Swiss placement from elimination results and detected the tournament tab.
- **1.5.0** matched member numbers on visible tournament standings.
- **1.4.0** added manual qualification markers, counters and export fields.

### 1.3.0–1.3.1 — Sharing

- **1.3.1** added year and category selectors directly in Share. Changing either keeps the edited nickname and background.
- **1.3.0** added single-page PDF downloads alongside PNG and clipboard export. Cards support all years and a combined Majors + Locals view.

### 1.2.0–1.2.2 — History and event recognition

- **1.2.2** added French themed events and starter deck events, counted eligible side events as locals and excluded retail entries.
- **1.2.1** included French One Piece releases alongside English events.
- **1.2.0** switched to 20-event pages, detected repeated pages, expanded title matching and added year selectors to the popup. The history counter explains filtered entries.

### 1.1.0 — Multiple seasons

- Added year tabs, an All years view, combined results and CSV export for the selected period. Win rate uses matches across the selection.
- Imported earlier season snapshots, preserved drop and attendance changes and flagged missing or unreadable histories. Added a way to refresh incomplete local results.

## Tests

Run the following commands from the repository root with Node.js 22.7 or newer. The browser checks use simulated results and a temporary Chrome profile. Set CHROME_PATH if Chrome is outside the default installation path.

```sh
node --test tests/recap.test.mjs
node tests/ui.mjs
node tests/ui.mjs popup
node tests/ui.mjs card
```

## Feedback

Recap is an independent project and is not affiliated with Bandai. It uses an unofficial TCG+ API that may change without notice. Recap has not had an independent security audit.

When reporting a problem with [this fork](https://github.com/om3g4zell/OpTcg-IRL-stats), include your browser version, Recap version, and what happened. Keep account details, sign-in information, exports, and unredacted screenshots out of public issues.

[MIT License](LICENSE) · [Privacy](PRIVACY.md) · [Map data](MAP-DATA.md)
