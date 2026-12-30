// Newest first. Add an entry for every new version: test/changelog.test.js fails without one.
window.O7_CHANGELOG = [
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
    ["Angles", "All-22, Sideline and End Zone jump within the play."],
    ["Find snap", "Under the video. Checks only the clip on screen."],
    ["Focus", "Under the video. Drag a box on the left to enlarge it on the right."],
    ["Draw", "Open the Draw tab, pick a tool and colour, drag on the video. 360 spin turns the rings."],
    ["Track route", "Draw a tight circle on one player, then Track route."],
    ["Compare", "Under the video. Set the snap on each side, then play together."],
    ["Diagram", "Field set from down and distance. Add players, routes or tracked routes."],
    ["Study", "Meeting notes, matchup history and tendencies."],
    ["Updates", "A notice appears when a new release is published."]
  ].map(row).join("") + "<h3>Shortcuts</h3><p>Space play or pause<br>← → previous or next play<br>, . one frame<br>S slow motion<br>D Draw tab<br>F Focus<br>G find snap<br>T track route<br>U undo drawing<br>H this guide</p>";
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
  // tell the person when a new release is out, without them having to look
  const app = window.official7;
  if (!app?.onAppUpdateStatus) return;
  let told = false;
  const banner = document.createElement("button");
  banner.className = "btn primary";
  banner.style.cssText = "position:fixed;left:50%;transform:translateX(-50%);bottom:18px;z-index:60";
  banner.hidden = true;
  banner.textContent = "New update out now. Click to update";
  banner.addEventListener("click", () => action.click());
  document.body.appendChild(banner);
  app.onAppUpdateStatus((state) => {
    if (!["available", "downloading", "downloaded"].includes(state.status)) return;
    banner.hidden = false;
    if (!told) new Notification("Official 7", { body: "A new update is out now" });
    told = true;
  });
  const check = () => app.checkForAppUpdates().catch(() => {});
  setTimeout(check, 5000);
  setInterval(check, 30 * 60 * 1000);
})();
