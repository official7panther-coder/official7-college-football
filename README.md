# Official 7 Big Board for Windows

This Electron desktop app packages the Official 7 Big Board and keeps rankings, notes, custom players, video links, and game assignments on this device. Player season totals come from the supplied workbook; ESPN provides the 2026 player game log. Owner uploads are written directly to the public GitHub repository and do not place write credentials in customer builds.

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

The app ships with 168 ranked players, overall and position ranks, measurables, and season totals imported from the supplied `2027_NFL_Big_Board 1.xlsx` workbook. Comment values are imported as provided; where a comment lists no stats beyond games played, the app does not invent any. There is no live Tankathon refresh. Existing personal board order, notes, custom players, and film assignments are retained; new workbook prospects are appended in source-rank order.

## Player stats and Watch Film

The 168 imported players' season totals are static workbook data. Open **Watch Film** to browse the board and saved local film profiles. The collapsible ESPN 2026 game log resolves a player using an exact normalized name and school roster match, then shows the stats ESPN actually returns for that player's position in collapsible stat-category sections. Select a week/game and stat to filter its totals and matching clips; when no clip matches, the video pane clears. No athlete ID is guessed. Missing, ambiguous, or unavailable ESPN matches are reported.

ESPN game-log response documentation: [cfbfastR ESPN College Football Player Game Log reference](https://cfbfastr.sportsdataverse.org/reference/espn_cfb_player_gamelog.html). The app requests the underlying ESPN web-v3 endpoint directly.

## Owner film uploads

From **Watch Film**, open **Owner upload setup** and save a GitHub fine-grained token restricted to `official7panther-coder/official7-college-football`, with **Contents: read and write** (the token's default **Metadata: read** is also used). The authenticated account must be a repository administrator; the app checks this before saving and before publishing. A classic token requires the `repo` scope and the same administrator role. The token is encrypted with Windows secure storage and is never included in the app package or exposed to public users. Public customers need no token and can only read repository film. The owner can upload MP4, WebM, MOV, M4V, or OGG files up to 50 MB; each upload and its player/week/game/stat mapping is committed to `official7panther-coder/official7-college-football`. Select a per-game stat before uploading to associate the clip with that stat.

Public users read videos and mappings from `assets/shared-film/` and `data/shared-film-clips.json` in the repository. A normal repository download or clone therefore includes the shared videos. The packaged app also includes the current manifest and reads it without GitHub write access.

The app version is shown in the top toolbar. In an installed release, select **Update now** to check the public GitHub Releases feed. An available update downloads with progress; **Install and restart** appears only after download and asks for confirmation before replacing the app. Updates are unavailable when running from `npm start`.

## Build the installer

```powershell
npm run dist
```

The Windows x64 NSIS installer is written to `release`.

Push a `v*.*.*` tag to run the Windows release workflow, which tests the project and publishes the installer and `latest.yml` updater metadata to the public GitHub release. The workflow uses the repository's built-in `GITHUB_TOKEN`.
