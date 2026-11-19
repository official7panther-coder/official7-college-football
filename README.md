# Official 7 Big Board for Windows

This Electron desktop app packages the Official 7 Big Board and keeps rankings, notes, custom players, video links, game assignments, and uploaded video files on this device. It has no app account or cloud backend.

The supplied Official 7 logo is used for the app window, Windows executable, installer and uninstaller, and Windows taskbar identity. The original logo and the generated multi-size Windows icon are stored in `assets`.

## Requirements

- Node.js and npm
- Windows x64 for building the Windows installer

## Run locally

```powershell
npm install
npm start
```

The app's player rankings and other state continue to use the HTML app's `localStorage` and `IndexedDB` storage. Electron keeps this data in the app's local user-data profile on this Windows PC.

The app ships with the 168 players, overall and position ranks, measurables, and season totals from the supplied Tankathon workbook. Comment values are imported as provided; where a comment lists no stats beyond games played, the app does not invent any. There is no live Tankathon refresh. Existing personal board order, notes, custom players, and film assignments are retained; new workbook prospects are appended in source-rank order.

## CollegeFootballData player stats

Open **CFBD Settings** from **Watch Film** and enter a personal API key from [CollegeFootballData.com](https://collegefootballdata.com/). The key is encrypted with Windows secure storage on this PC and is not included in board exports or share links. Remove it from the same settings dialog at any time. Player season stats, all available per-game stat categories, and 2026 roster search use the official CFBD API; an internet connection and a valid key are required.

Open **Watch Film** from the home page to browse Big Board players, saved film-only players, or search the CFBD 2026 roster for players outside the board. Selecting an outside player saves their local film profile without adding them to the board. Imported workbook season totals appear alongside CFBD stats when available; the season totals panel and ESPN game-log panel can each be collapsed and reopened. Watch Film separately resolves the player against the school's ESPN 2026 roster using an exact normalized name match, then loads ESPN's documented athlete game-log endpoint. Choose a week/game from the dropdown to show that game's score/result and per-game player totals, and filter its film clips to that same game. The stat filter is populated from metrics actually returned for that player/position, such as passing attempts, completions, yards, and interceptions when available. No athlete ID is guessed: missing or ambiguous roster matches, invalid IDs, and unavailable logs are reported, with CFBD's game schedule used as a fallback where available. If no clip is assigned, the selected game remains visible and ready for one. Choose **Set game for new clips** to assign new video, or select an existing clip followed by **Set selected clip to this game** to change its assignment. **Add game** lets you label a game not listed by either source. Clips without an assignment remain available under **Unassigned clips**. Existing videos are not automatically split into game clips; add each clip and assign its game. ESPN game-log lookup does not require the CFBD API key.

Uploaded video files and film assignments currently remain on the device where they were added. Sharing uploads across all users requires a cloud-storage provider and account configuration; no service credentials are embedded in the app.

ESPN game-log response documentation: [cfbfastR ESPN College Football Player Game Log reference](https://cfbfastr.sportsdataverse.org/reference/espn_cfb_player_gamelog.html). The app requests the underlying ESPN web-v3 endpoint directly.

The app version is shown in the top toolbar. In an installed release, select **Update now** to check the public GitHub Releases feed. An available update downloads with progress; **Install and restart** appears only after download and asks for confirmation before replacing the app. Updates are unavailable when running from `npm start`.

## Build the installer

```powershell
npm run dist
```

The Windows x64 NSIS installer is written to `release`. For version 1.0.4, run `Official 7 Big Board-1.0.4-Setup.exe` to install the app.

Push a `v*.*.*` tag to run the Windows release workflow, which tests the project and publishes the installer and `latest.yml` updater metadata to the public GitHub release. The workflow uses the repository's built-in `GITHUB_TOKEN`.
