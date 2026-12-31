const { test } = require("node:test"),
  assert = require("node:assert/strict");
const P = require("../docs/people"),
  { connect } = require("../hunter"),
  L = require("../docs/live"),
  { csvCell } = require("../docs/export");
const key = "example.com",
  address = "casey.jones@example.com";
const role = () =>
  P.candidate(
    "Casey Jones",
    "Head of Marketing",
    "https://example.com/team",
    "SEO lead",
    "Company team page",
  );
const row = () => ({
  key,
  company: "Example",
  route: "Hold",
  crm: "",
  reasons: [],
  live: {
    people: { target: "SEO lead", contacts: [role()], observed: "2026-01-01" },
  },
});
const page = (content, props = {}) => ({
  data: { url: "https://example.com/team", content, ...props },
});
const extract = (raw) => P.extract(raw, key, "Example", "SEO lead", L.host);
const valid = {
  email: address,
  status: "valid",
  mx_records: true,
  smtp_check: true,
  accept_all: false,
  webmail: false,
  disposable: false,
  block: false,
};
async function mock(changes = {}, limit = 3) {
  const calls = [];
  const replies = {
    account: { plan_name: "Free", requests: { credits: { remaining: 25 } } },
    "email-finder": {
      email: address,
      first_name: "Casey",
      last_name: "Jones",
      verification: { status: "valid" },
    },
    "email-verifier": valid,
    ...changes,
  };
  const fetcher = async (url, opts) => {
    assert.equal(url.origin, "https://api.hunter.io");
    assert.equal(opts.redirect, "error");
    assert.equal(opts.headers["X-API-KEY"], "fake-secret");
    assert.ok(!url.href.includes("fake-secret"));
    const api = url.pathname.split("/").at(-1);
    calls.push(api);
    return { ok: true, json: async () => ({ data: replies[api] }) };
  };
  return { verify: await connect("fake-secret", { fetcher, limit }), calls };
}
test("Signal-specific functional owner outranks CMO and founder, duplicates merge", () => {
  const rows = extract(
    page(
      "## Our Management Team\n* [Board of Directors](https://example.com/board)\n### Taylor Smith\n#### Co-Founder and CEO\n### Morgan Lee\n#### Head of SEO\n### Casey Jones\n#### Chief Marketing Officer\n### Morgan Lee\nHead of SEO\n## Investors\nSam Green\nCEO",
    ),
  );
  assert.deepEqual(
    rows.map((p) => p.name),
    ["Morgan Lee", "Casey Jones", "Taylor Smith"],
  );
});
test("Customer quotes and other companies are not employer evidence", () => {
  const p = page(
    "“Text,” said Casey Jones, Head of Marketing at Example. “Text.”\n“Other,” said Alex Jones, CEO of Another.",
    { url: "https://example.com/newsroom/post" },
  );
  assert.deepEqual(
    extract(p).map((p) => p.name),
    ["Casey Jones"],
  );
  assert.equal(
    extract(
      page("Chris Tester\nChief Marketing Officer", {
        finalUrl: "https://other.com/team",
      }),
    ).length,
    0,
  );
});
test("Published addresses stay separate and generic, personal or mismatched addresses are rejected", () => {
  const list = extract(
    page("Casey Jones\nChief Marketing Officer\n" + address),
  );
  assert.equal(list[0].status, "Published · unverified");
  for (const email of [
    "press@example.com",
    "casey@example.net",
    "someone@example.com",
    "casey@example.com.example.org",
  ])
    assert.equal(P.emailFor(email, key, "Casey Jones"), "");
  const r = row();
  r.live.people.contacts = list;
  assert.ok(P.toCsv([r], csvCell).includes(address));
  assert.ok(!P.toCsv([r], csvCell, true).includes(address));
});
test("Discovered management link is used, CRM holds prevent source requests", async () => {
  const r = row(),
    calls = [];
  const load = async (u) => {
    calls.push(u);
    return u.endsWith("/leadership")
      ? page("Casey Jones\nChief Marketing Officer", {
          url: "https://example.com/leadership",
        })
      : page("[Meet us](https://example.com/leadership)", {
          url: "https://example.com/",
        });
  };
  const info = await P.discover(r, { load, host: L.host });
  assert.equal(info.contacts[0].name, "Casey Jones");
  r.crm = "customer";
  await P.discover(r, { load, host: L.host });
  assert.equal(calls.length, 2);
});
test("A valid matching verifier result can reach the private verified export", async () => {
  const r = row(),
    { verify, calls } = await mock();
  await verify(r);
  assert.deepEqual(calls, ["account", "email-finder", "email-verifier"]);
  assert.ok(P.toCsv([r], csvCell, true).includes(address));
  r.crm = "do not contact";
  assert.ok(!P.toCsv([r], csvCell, true).includes(address));
});
test("Catch-all, wrong domain, blocked, unknown, disposable, webmail and failed checks stay out", async () => {
  for (const failure of [
    { accept_all: true },
    { status: "unknown" },
    { status: "accept_all" },
    { email: "casey@example.org" },
    { block: true },
    { disposable: true },
    { smtp_check: false },
    { mx_records: false },
    { webmail: true },
  ]) {
    const r = row(),
      { verify } = await mock({ "email-verifier": { ...valid, ...failure } });
    await verify(r);
    assert.ok(!P.toCsv([r], csvCell).includes(address));
  }
});
test("Hunter enforces Free plan, positive balance and a shared request cap", async () => {
  await assert.rejects(mock({ account: { plan_name: "Growth" } }));
  await assert.rejects(
    mock({
      account: { plan_name: "Free", requests: { credits: { remaining: 0 } } },
    }),
  );
  const { verify, calls } = await mock({}, 1);
  await verify(row());
  await verify(row());
  assert.deepEqual(calls, ["account", "email-finder"]);
});
test("Suppression precedes contact search and verification", async () => {
  const { verify, calls } = await mock();
  for (const props of [
    { crm: "customer" },
    { account: { stage: "Held" } },
    { ref: { related_record: "Parent" } },
    { reasons: ["Conflicting duplicate fields"] },
  ]) {
    await verify({ ...row(), ...props });
  }
  assert.deepEqual(calls, ["account"]);
});
test("Directory fallback verifies matching corporate addresses before exporting", async () => {
  const r = row();
  r.live.people.contacts = [];
  const { verify, calls } = await mock({
    "domain-search": {
      emails: [
        {
          type: "personal",
          value: address,
          first_name: "Casey",
          last_name: "Jones",
          position: "VP Marketing",
        },
      ],
    },
  });
  await verify(r);
  assert.deepEqual(calls, ["account", "domain-search", "email-verifier"]);
  assert.match(P.toCsv([r], csvCell, true), /casey.jones@example.com/);
});

test("Finder cannot reassign an address belonging to a namesake", async () => {
  const r = row();
  const { verify, calls } = await mock({
    "email-finder": {
      email: address,
      first_name: "Casey",
      last_name: "Smith",
      verification: { status: "valid" },
    },
  });
  await verify(r);
  assert.deepEqual(calls, ["account", "email-finder"]);
  assert.equal(P.toCsv([r], csvCell, true).split("\r\n").length, 1);
});
