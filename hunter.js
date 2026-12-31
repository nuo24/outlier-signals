"use strict";
// Local-only transport. Never load this file from Pages or print a provider response.
const People = require("./docs/people");
async function connect(key, { limit = 3, fetcher = fetch } = {}) {
  if (
    !key ||
    key === "test-api-key" ||
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 50
  )
    throw Error(
      "Set a private HUNTER_API_KEY and a request limit from 1 to 50.",
    );
  let remaining = limit;
  async function get(endpoint, params = {}) {
    if (endpoint !== "account") {
      if (!remaining) return;
      remaining--;
    }
    const url = new URL("https://api.hunter.io/v2/" + endpoint);
    url.search = new URLSearchParams(params);
    let res;
    try {
      res = await fetcher(url, {
        headers: { "X-API-KEY": key },
        redirect: "error",
        signal: AbortSignal.timeout(18000),
      });
      if (res.ok) return (await res.json()).data;
    } catch {}
    remaining = 0;
    throw Error(
      "Hunter unavailable. No further provider requests in this run.",
    );
  }
  const account = await get("account");
  if (account?.plan_name?.trim().toLowerCase() !== "free")
    throw Error(
      "Hunter Free plan could not be confirmed. No lookups attempted.",
    );
  const pool = account.requests?.credits?.remaining;
  if (!Number.isFinite(pool) || pool < 1)
    throw Error("No confirmed free credits available.");
  remaining = Math.min(remaining, Math.floor(pool));
  return async (row) => {
    const info = row.live?.people;
    if (!info || info.skipped || People.suppressed(row) || !remaining) return;
    const domain = row.key;
    // Prefer the public attribution. Fall back to a department search only for missing decision-makers.
    if (!info.contacts.some((c) => c.score >= 85)) {
      const data = await get("domain-search", {
        domain,
        type: "personal",
        department: "marketing,executive",
        limit: 10,
      });
      const leads = [];
      for (const rec of data?.emails || []) {
        if (!rec.first_name || !rec.last_name || rec.type !== "personal")
          continue;
        const name = rec.first_name + " " + rec.last_name;
        const email = People.emailFor(rec.value, domain, name);
        if (!email) continue;
        const match = People.candidate(
          name,
          rec.position,
          "https://hunter.io/search/" + domain,
          info.target,
          "Hunter directory · confirm tenure",
        );
        if (match) leads.push({ ...match, suggested: email });
      }
      info.contacts = People.rank([...info.contacts, ...leads]);
    }
    for (const p of info.contacts.slice(0, 3)) {
      if (!remaining) break;
      let email = p.email || p.suggested;
      if (!email) {
        const data = await get("email-finder", {
          domain,
          full_name: p.name,
          verification_status: "valid",
        });
        if (data?.verification?.status !== "valid" || data.accept_all === true)
          continue;
        const returned = [data.first_name, data.last_name]
          .filter(Boolean)
          .join(" ")
          .trim();
        if (!returned || returned.toLowerCase() !== p.name.toLowerCase())
          continue;
        email = People.emailFor(data.email, domain, p.name);
      }
      if (!email || !remaining) continue;
      const v = await get("email-verifier", { email });
      p.verifiedAt = new Date().toISOString();
      p.emailSource = "https://hunter.io/email-verifier";
      if (
        v?.email?.toLowerCase() === email &&
        v.status === "valid" &&
        v.accept_all === false &&
        v.smtp_check === true &&
        v.mx_records === true &&
        v.webmail === false &&
        v.disposable === false &&
        v.block === false
      ) {
        p.email = email;
        p.status = "Verified";
      } else {
        p.email = "";
        p.status =
          v?.accept_all || v?.status === "accept_all"
            ? "Catch-all · withheld"
            : "Not verified · withheld";
      }
    }
  };
}
module.exports = { connect };
