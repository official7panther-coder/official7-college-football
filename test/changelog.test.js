const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

test("the current version has an update history entry", () => {
  const { version } = require("../package.json");
  const log = fs.readFileSync(path.join(__dirname, "..", "data", "changelog.js"), "utf8");
  assert.ok(log.includes(`["${version}",`), `Add ${version} to data/changelog.js`);
});
