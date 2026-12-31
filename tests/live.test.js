const { test } = require("node:test");
const assert = require("node:assert/strict");
const Live = require("../docs/live");
const E = require("../docs/enrich-core");
const { auditCsv, csv } = require("../docs/export");
const domain = "samplecompany.com",
  site = "https://" + domain + "/";
const claim = (value, year) => ({
  mainsnak: { datavalue: { value } },
  qualifiers: year
    ? { P585: [{ datavalue: { value: { time: "+" + year + "-01-01" } } }] }
    : {},
});
function fixture({
  wiki = site,
  org = site,
  finalUrl = site,
  fail = false,
} = {}) {
  const calls = [];
  const adapter = Live.create(async (url) => {
    calls.push(url);
    const u = new URL(url);
    switch (u.hostname) {
      case "r.jina.ai":
        if (fail) throw Error("HTTP 429");
        return {
          data: {
            url: site,
            finalUrl,
            title: "SampleCompany | Data platform",
            description: "A database for teams",
            content: "[Careers](https://jobs.ashbyhq.com/sample)",
          },
        };
      case "api.microlink.io":
        return {
          data: {
            url: site,
            title: "SampleCompany",
            description: "A database",
          },
        };
      case "www.wikidata.org":
        if (u.searchParams.get("action") === "wbsearchentities")
          return { search: [{ id: "Q11" }] };
        if (u.searchParams.get("props") === "labels")
          return { entities: { Q15: { labels: { en: { value: "Berlin" } } } } };
        return {
          entities: {
            Q11: {
              id: "Q11",
              labels: { en: { value: "SampleCompany" } },
              claims: {
                P856: [claim(wiki)],
                P571: [claim({ time: "+2017-06" })],
                P159: [claim({ id: "Q15" })],
                P1128: [
                  claim({ amount: "+500" }),
                  claim({ amount: "+24" }, 2023),
                  claim({ amount: "+45" }, 2024),
                ],
              },
            },
          },
        };
      case "api.github.com":
        return u.pathname.endsWith("/repos")
          ? [
              { language: "CSS", fork: true },
              { language: "Python", pushed_at: "2026-12-17T09:00:00Z" },
            ]
          : { type: "Organization", blog: org, public_repos: 14 };
      case "api.ashbyhq.com":
        return {
          jobs: [
            {
              title: "Marketing Engineer",
              jobUrl: "https://jobs.ashbyhq.com/sample/job",
            },
            { title: "Designer" },
            { title: "Hidden", isListed: false },
          ],
        };
      case "autocomplete.clearbit.com":
        return [
          { name: "SampleCompany", domain },
          { name: "SampleCompany", domain: "another.org" },
        ];
      default:
        throw Error("Unexpected request");
    }
  });
  return { ...adapter, calls };
}
test("A new domain receives eight fields with dated counts and independently linked evidence", async () => {
  const live = await fixture().research(domain);
  assert.equal(live.coverage, 8);
  assert.equal(live.sources.length, 4);
  assert.equal(live.employees, "45 (2024)");
  assert.equal(live.location, "Berlin");
  assert.equal(live.github.languages, "Python");
  assert.equal(live.github.pushed, "2026-12-17");
  assert.equal(live.hiring.count, 2);
  assert.equal(live.hiring.related, 1);
  assert.equal(live.summary, "A database for teams");
});
test("Different domains with similar names supply no GitHub or registry facts", async () => {
  const live = await fixture({
    wiki: "https://othersite.com",
    org: "other.org",
  }).research(domain);
  assert.equal(live.github, undefined);
  assert.equal(live.employees, undefined);
  assert.equal(live.founded, undefined);
});
test("Redirect to another domain blocks website attribution and handoff", async () => {
  const live = await fixture({ finalUrl: "https://other.org/" }).research(
    domain,
  );
  assert.equal(live.title, undefined);
  assert.equal(
    Live.attach({ key: domain, reasons: [], route: "Review" }, live).route,
    "Hold",
  );
});
test("URLs outside the public company and board formats are rejected", async () => {
  for (const d of [
    "localhost",
    "127.0.0.1",
    "dept.internal",
    "x.test",
    "me@google.com",
    "http://bad.local/",
    "https://user:x@foo.com",
  ])
    assert.equal(Live.host(d), "");
  for (const u of [
    "javascript:alert(1)",
    "https://jobs.lever.co.evil.org/one",
    "https://evil.com/one",
    "https://jobs.ashbyhq.com/../",
  ])
    assert.equal(Live.boardUrl(u), "");
  assert.match(
    Live.boardUrl("https://jobs.lever.co/hello"),
    /^https:\/\/api.lever.co\//,
  );
  assert.match(
    Live.boardUrl("https://job-boards.greenhouse.io/company"),
    /boards-api.greenhouse.io/,
  );
});
test("Name lookup returns deduplicated suggestions, never auto-selects one", async () => {
  const api = fixture();
  const choices = await api.lookup("SampleCompany");
  assert.deepEqual(
    choices.map((c) => c.domain),
    [domain, "another.org"],
  );
  assert.ok(api.calls.every((x) => !x.includes("jina.ai")));
});
test("Fallback survives an unavailable reader and reports the provider error", async () => {
  const live = await fixture({ fail: true }).research(domain);
  assert.equal(live.title, "SampleCompany");
  assert.match(live.notes[0], /429/);
});
test("Batch duplicates are researched once with no CRM details or URL paths in requests", async () => {
  const api = fixture();
  const rows = E.build(
    [],
    [],
    E.parse(
      "domain,company,product_category,crm_status\n" +
        site +
        "confidential,LocalName,SuperSecret,prospect\n" +
        domain +
        ",,,customer",
    ),
  );
  const out = await Live.run(rows, api);
  assert.equal(out.length, 1);
  assert.equal(out[0].route, "Hold");
  assert.equal(out[0].category, "SuperSecret");
  assert.equal(out[0].company, "LocalName");
  assert.doesNotMatch(
    api.calls.join(" "),
    /confidential|LocalName|SuperSecret|customer/,
  );
  assert.equal(api.calls.filter((x) => x.includes("r.jina.ai")).length, 1);
  assert.match(auditCsv(out, "2026-12-31"), /Python/);
  assert.equal(csv([], "clay", "2026-12-31", out).split("\r\n").length, 1);
});
test("Unreachable sources stay blank and cancellation ends the batch", async () => {
  const api = Live.create(async () => {
    throw Error("offline");
  });
  const live = await api.research(domain);
  assert.equal(live.coverage, 0);
  assert.deepEqual(live.sources, []);
  const ctrl = new AbortController();
  ctrl.abort();
  await assert.rejects(
    () => Live.run([{ key: domain }], { signal: ctrl.signal }),
    /abort/i,
  );
});
test("Unknown and unsafe links do not become role links, engineering roles rank first", () => {
  const result = Live.jobs("https://api.lever.co/v0/postings/sample", [
    { text: "Growth manager", hostedUrl: "https://jobs.lever.co/sample/m" },
    { text: "GTM specialist", hostedUrl: "javascript:bad" },
    { text: "Growth Engineer", hostedUrl: "https://jobs.lever.co/sample/e" },
  ]);
  assert.equal(result.roles.length, 2);
  assert.equal(result.roles[0].title, "Growth Engineer");
});
