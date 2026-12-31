const { test } = require("node:test"),
  assert = require("node:assert/strict");
const { csv, csvCell } = require("../docs/export.js");
global.window = {};
require("../docs/data.js");
const { accounts, observed } = window.SIGNALS;
require("../docs/research.js");
const E = require("../docs/enrich-core.js");
const batch = E.build(accounts, window.RESEARCH);
const holds = [
  "brex.com",
  "stack-ai.com",
  "inspiraadvantage.com",
  "showpad.com",
];
for (const f of ["hubspot", "clay"]) {
  test(f + " exports one row per review account and blocks holds", () => {
    const result = csv(accounts, f, observed.slice(0, 10), batch);
    assert.equal(result.split("\r\n").length, 11 + 1);
    for (const a of accounts)
      assert.equal(
        result.includes('"' + a.domain + '"'),
        a.stage === "Priority" && !holds.includes(a.domain),
      );
    assert.ok(!result.includes("undefined"));
    assert.ok(
      result.startsWith(
        f === "hubspot"
          ? '"Company name","Company domain name"'
          : '"Company","Domain"',
      ),
    );
  });
}
test("CSV formula prefixes and embedded quotes", () => {
  for (const prefix of [" +", "@", "-", "=", "\t="])
    assert.equal(csvCell(prefix + "SUM(1,1)")[1], String.fromCharCode(39));
  assert.equal(csvCell('a,"b"'), '"a,""b"""');
});
