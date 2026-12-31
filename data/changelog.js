// Newest first. Add an entry for every new version: test/changelog.test.js fails without one.
window.O7_CHANGELOG = [
  ["3.8.0", "2026-12-31", ["Body scan draw tool", "Body outline now shows", "Ten animated spotlights", "Focus: spotlight, outline and smoother follow", "Focus export fix"]],
  ["3.7.0", "2026-12-31", ["Body outline around tracked players", "Restyled inputs, pop-ups, cards and rankings"]],
  ["3.6.0", "2026-12-30", ["Hold on a player to scan and track him", "Tracking progress bar in full screen", "Cut the end off a play", "Game selector in the film room", "Export Focus side by side", "New button style"]],
  ["3.5.0", "2026-12-30", ["Z key: drag a box to zoom", "Position tabs in rankings", "Remove a play from a player", "Calmer focus camera", "Lighter video export"]],
  ["3.4.0", "2026-12-30", ["Body scanner: player detector drives Focus and spotlights", "Spotlights track as soon as you draw them", "Spotlight processor replaces Click Track"]],
  ["3.3.0", "2026-12-30", ["Focus: mark, follow and fix each player", "Close-up widens so players stay in view", "Name, hide and delete tracked players", "Advanced tracker settings now open and work"]],
  ["3.2.3", "2026-12-30", ["Fixed Google Drive video loading through the Electron o7drive protocol", "Added robust Drive ID parsing and packaged-Electron stream compatibility"]],

  ["3.2.2", "2026-12-30", ["Spotlight tracking now applies to every player highlight and drawing shape", "Added Halo, Pulse, Spotlight Box and Spotlight Trail styles", "Click Track follows the selected drawing instead of only circles"]],

  ["3.2.1", "2026-12-30", ["Drive video playback downloads each file once into a local cache", "Seeking and repeated playback use local byte ranges instead of repeated Drive requests", "Incomplete cache files are isolated and concurrent downloads are coalesced"]],

  ["3.2.0", "2026-12-30", ["Persistent numbered multi-spotlight tracking with per-player visibility filters", "Click Track workflow with manual reacquisition and correction-ready keyframes", "Independent WR/CB matchup Focus tracking with synchronized crop", "Advanced drawing, labels, trails, dimming and professional tracking controls"]],

  ["3.1.1", "2026-12-30", ["Tracker uses adaptive search and velocity prediction", "Camera-motion smoothing reduces drift during pans", "Confidence gating and reacquisition prevent jumps to empty grass or another player"]],
  ["3.1.0", "2026-12-30", ["Loop a play from 2 seconds before the snap to the whistle", "Set snap and whistle yourself, go to snap, 2 seconds before snap", "Arrows step frames, S goes to the snap, [ ] change play, M slow motion", "Playlists", "Slow motion at the snap", "Player clip reel with notes", "Tracker and Focus ignore yard lines and allow for the camera panning", "All-22 view renamed SB", "Update pop-up removed"]],
  ["3.0.0", "2026-12-30", ["Tracker asks for a click when unsure", "Focus box follows the players inside it", "Snap marker on the timeline", "Defensive zones and routes on video", "Route filter", "Build 11 v 11 from players marked on the video"]],
  ["2.9.0", "2026-12-30", ["Guide and shortcuts", "Player-only tracker", "Focus window", "Filter builder", "Draw tab, 3D rings and 360 spin", "Snap for the clip on screen", "SB view is All-22"]],
  ["2.8.0", "2026-12-30", ["Snap finder", "Better route tracker and tracked routes on diagrams", "Update notification", "Table shows only the player’s plays", "Meeting mode, matchup history and tendencies"]],
  ["2.7.0", "2026-12-30", ["Big board updated to the Tankathon 2027 ranking", "Box light, beam, brackets, ground ring and name tag", "Matchup focus window", "Pocket play list", "Yardage filter", "MP4 export"]],
  ["2.6.0", "2026-12-29", ["Click-along player tracking", "Marked field diagrams set from down, distance and ball spot", "Quick routes and 11 v 11 line up", "Spotlights no longer darken the video twice"]],
  ["2.5.0", "2026-12-29", ["Updates tab showing what changed in each version"]],
  ["2.4.0", "2026-12-29", ["Circle or spotlight follows a player", "Diagrams can use a video frame and tracked routes", "Personnel tag"]],
  ["2.3.0", "2026-12-29", ["Find End Zone views", "Field calibration", "Play diagrams", "Draw on and export a comparison"]],
  ["2.2.0", "2026-12-29", ["Snap sync and shared controls", "Four-way view and overlay", "Timed drawings and follow marker"]],
  ["2.1.0", "2026-12-29", ["Cut-ups across games", "Video export with drawings", "Voice notes", "Side-by-side compare", "Formation, coverage and route tags", "Throw chart", "Distance line"]],
  ["2.0.0", "2026-12-29", ["More drawing tools", "Drive backup", "Zoom", "Cleaner Film Room look"]],
  ["1.9.0", "2026-12-29", ["Drawing menu in full screen", "Game report", "Full-width table"]],
  ["1.8.1", "2026-12-29", ["Timeline for each play and camera angle"]],
  ["1.8.0", "2026-12-29", ["Saved cut-ups, stat summary, keyboard controls, drawing, PDF report"]],
  ["1.7.1", "2026-12-29", ["Choosing a stat filters the table"]],
  ["1.7.0", "2026-12-29", ["Press-to-watch breakdown table with column filters"]],
  ["1.6.1", "2026-12-29", ["Move film to another player", "Stat counts and play names"]],
  ["1.6.0", "2026-12-29", ["PBP tab and stat lists"]],
  ["1.5.0", "2026-12-29", ["Open games from Drive, XChange play cuts, CSV import"]],
  ["1.4.1", "2026-12-29", ["Drive stays connected", "Add film layout fixed"]],
  ["1.4.0", "2026-12-29", ["Upload video to Google Drive"]],
  ["1.3.0", "2026-12-29", ["All-22, Sideline and End Zone angles", "Add film button", "ESPN play-by-play", "Available film list"]]
];
(() => {
  const action = document.getElementById("app-update-action");
  if (!action) return;
  const button = document.createElement("button");
  button.className = "btn";
  button.textContent = "Updates";
  const dialog = document.createElement("dialog");
  dialog.style.cssText = "width:min(560px,92vw);max-height:85vh;background:#0a1530;color:#e8f0ff;border:1px solid #2b6fd6;border-radius:14px;padding:20px";
  dialog.innerHTML = '<form method="dialog" style="float:right"><button class="btn">Close</button></form><h2>Update history</h2>' +
    window.O7_CHANGELOG.map(([version, date, items]) => `<h3>${version} <small style="opacity:.6">${date}</small></h3><ul>${items.map((text) => `<li>${text}</li>`).join("")}</ul>`).join("");
  document.body.appendChild(dialog);
  button.addEventListener("click", () => dialog.showModal());
  action.before(button);
  // how to use each feature, plus keyboard shortcuts
  const help = document.createElement("dialog");
  help.style.cssText = dialog.style.cssText;
  const row = ([name, text]) => `<p><b>${name}</b><br>${text}</p>`;
  help.innerHTML = '<form method="dialog" style="float:right"><button class="btn">Close</button></form><h2>Guide</h2>' + [
    ["Add film", "Use + Add film. For a full game choose the Drive video, XChange file and CSV."],
    ["Table and Filter", "Press a row to watch. Pick a column, =, above or below, and a value, then Add filter."],
    ["Plays pocket", "The button at the bottom right. Same columns and filters as the table."],
    ["Angles", "SB, Sideline and End Zone jump within the play."],
    ["Snap", "Find snap guesses it. If wrong, pause on the snap and press Set snap here."],
    ["Loop, slow-mo, playlists, reel", "Buttons under the video."],
    ["Focus", "Under the video. Drag a box on the left to enlarge it on the right."],
    ["Draw", "Open the Draw tab, pick a tool and colour, drag on the video. 360 spin turns the rings."],
    ["Track route", "Draw a tight circle on one player, then Track route."],
    ["Compare", "Under the video. Set the snap on each side, then play together."],
    ["Diagram", "Field set from down and distance. Add players, routes or tracked routes."],
    ["Study", "Meeting notes, matchup history and tendencies."],
    ["Updates", "Press Updates to see what changed in each version."]
  ].map(row).join("") + "<h3>Shortcuts</h3><p>Space play or pause<br>← → or , . one frame<br>[ ] previous or next play<br>S go to snap<br>M slow motion<br>D Draw tab<br>F Focus<br>G find snap<br>T track route<br>U undo drawing<br>H this guide</p>";
  document.body.appendChild(help);
  const guideButton = document.createElement("button");
  guideButton.className = "btn";
  guideButton.textContent = "Guide";
  guideButton.addEventListener("click", () => help.showModal());
  action.before(guideButton);
  const keys = { d: ".o7-tab", f: ".o7-seek [data-focus]", g: ".o7-seek [data-snap]", t: '[data-tool="track"]', u: '[data-tool="undo"]' };
  document.addEventListener("keydown", (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.target.closest("input,textarea,select") || document.querySelector("dialog[open]")) return;
    const key = event.key.toLowerCase();
    if (key === "h") help.showModal();
    else if (keys[key]) { const target = document.querySelector(keys[key]); if (target && target.closest("#o7-video-slot")?.offsetParent) target.click(); }
  });
})();
