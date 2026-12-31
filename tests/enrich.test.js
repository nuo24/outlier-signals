const { test } = require("node:test"),
  assert = require("node:assert/strict");
const E = require("../docs/enrich-core"),
  { csv, auditCsv } = require("../docs/export");
global.window = {};
require("../docs/data");
require("../docs/research");
const { accounts, observed } = window.SIGNALS,
  refs = window.RESEARCH;
const batch = E.build(accounts, refs),
  run = (text) => E.build(accounts, refs, E.parse(text));
test("Reviewed product sources and relationships cover the published priority cohort", () => {
  assert.equal(batch.length, 15);
  assert.equal(refs.length, 15);
  assert.equal(E.handoff(accounts, batch).length, 11);
  for (const r of batch) {
    assert.equal(r.source, "Research");
    assert.match(r.ref.product_source, /^https:\/\//);
    assert.match(r.ref.reviewed_utc, /^\d{4}-\d{2}-\d{2}$/);
    if (r.route === "Hold")
      assert.match(r.ref.relationship_source, /^https:\/\//);
  }
});
test("Normalizes URLs while retaining distinct subdomains and rejecting non-company IDs", () => {
  assert.equal(E.domain(" https://WWW2.Brex.com.:443/about?q=1"), "brex.com");
  assert.equal(E.domain("shop.brex.com"), "shop.brex.com");
  for (const d of [
    "",
    "name@brex.com",
    "ftp://brex.com",
    "localhost",
    "a..com",
    "127.0.0.1",
    "foo bar.com",
  ])
    assert.equal(E.domain(d), "");
});
test("Merge duplicates before filling gaps. Preserve supplied categories and names", () => {
  const [r] = run(
    '\ufeffdomain,company,product_category\r\nwww.reducto.ai,"A, ""B""",\r\nhttps://reducto.ai/help,,"My\ncategory"',
  );
  assert.equal(r.company, 'A, "B"');
  assert.equal(r.category, "My\ncategory");
  assert.equal(r.source, "Input");
  assert.equal(r.count, 2);
  assert.equal(r.route, "Review");
});
test("No false positive on a similar domain. No release for a missing or ambiguous reference", () => {
  assert.equal(run("domain\nstackai.com")[0].route, "Hold");
  assert.equal(E.handoff(accounts, E.build(accounts, [])).length, 0);
  assert.throws(() => E.build(accounts, [...refs, refs[0]]));
  assert.equal(run("domain,company\ngong.io,A\ngong.io,B")[0].route, "Hold");
});
test("All CRM blockers beat prospect, across either import order and both exports", () => {
  for (const status of ["customer", "do not contact", "open deal", "unknown"]) {
    for (const order of [
      ["prospect", status],
      [status, "prospect"],
    ]) {
      const rows = run(
        "domain,crm_status\ngong.io," +
          order[0] +
          "\nWWW.GONG.IO," +
          order[1] +
          "\nklaviyo.com,\ndoordash.com,\nbrex.com,prospect",
      );
      for (const format of ["clay", "hubspot"]) {
        const result = csv(accounts, format, observed, rows);
        assert.equal(result.split("\r\n").length, 2);
        assert.ok(result.includes("klaviyo.com"));
        assert.ok(!result.includes("gong.io"));
      }
    }
  }
});
test("Reject malformed imports rather than dropping a suppression", () => {
  for (const s of [
    "domain",
    "domain,crm\nbrex.com,dnc",
    "domain,domain\na.com,b.com",
    'domain\n"a.com',
    "domain\nbad",
    "domain\na.com,b.com",
    "domain\n" + "a.com\n".repeat(501),
  ])
    assert.throws(() => E.parse(s));
});
test("Fit can reorder without changing eligibility or the signal score", () => {
  const first = E.rank(batch, "Finance")[0];
  assert.equal(first.key, "brex.com");
  assert.equal(first.route, "Hold");
  assert.equal(first.account.score, 80);
});
test("Audit retains holds and protects spreadsheet cells, including unmatched companies", () => {
  const rows = run("domain,company\nbrex.com,\nexample.org,=1+2\nreducto.ai,");
  const audit = auditCsv(rows, observed);
  assert.equal(audit.split("\r\n").length, 4);
  assert.ok(audit.includes("Capital One"));
  assert.ok(audit.includes("'=1+2"));
  assert.ok(!audit.includes("undefined"));
});

test("CLI uses the same review gate and rejects unknown formats", () => {
  const { spawnSync } = require("node:child_process");
  const cli = (f) =>
    spawnSync(
      process.execPath,
      [require.resolve("../enrich.js"), "--format", f],
      { encoding: "utf8" },
    );
  for (const f of ["audit", "hubspot", "clay"]) {
    const result = cli(f);
    assert.equal(result.status, 0);
    assert.equal(
      result.stdout.trimEnd().split("\r\n").length,
      f === "audit" ? 16 : 12,
    );
    assert.equal(result.stdout.includes("brex.com"), f === "audit");
  }
  assert.equal(cli("other").status, 1);
});
