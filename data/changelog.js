// Newest first. Add an entry for every new version: test/changelog.test.js fails without one.
window.O7_CHANGELOG = [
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
})();
