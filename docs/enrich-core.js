"use strict";
// Domain rules adapted from Graphed Inc. tam-database (MIT, third_party/graphed/LICENSE).
// Local implementations of the enrichment-tables waterfall and tam-map fit/signal split.
const Enrich = (() => {
  function domain(value) {
    const raw = (value || "")
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, "");
    const host = raw
      .split(/[/?#]/)[0]
      .replace(/:\d+$/, "")
      .replace(/\.$/, "")
      .replace(/^www\d?\./, "");
    if (
      host.length > 253 ||
      !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/.test(
        host,
      ) ||
      !/\.[a-z]{2,}$|\.xn--[a-z0-9-]+$/.test(host)
    )
      return "";
    return host;
  }

  // Strict, bounded CSV input. Reject the whole batch if a suppression might be lost.
  function parse(text) {
    if (text.length > 250000 || text.includes("\0"))
      throw Error("Use plain text under 250,000 characters.");
    const rows = [];
    let fields = [],
      value = "",
      quoted = false,
      closed = false;
    const input = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n") + "\n";
    for (let i = 0; i < input.length; i++) {
      const c = input[i];
      if (quoted) {
        if (c !== '"') value += c;
        else if (input[i + 1] === '"') {
          value += c;
          i++;
        } else {
          quoted = false;
          closed = true;
        }
      } else if (c === "," || c === "\n") {
        fields.push(value.trim());
        value = "";
        closed = false;
        if (c === "\n") {
          if (fields.some(Boolean)) rows.push(fields);
          fields = [];
        }
      } else if (closed || (c === '"' && value.length))
        throw Error("Check CSV quotes near record " + (rows.length + 1) + ".");
      else if (c === '"') quoted = true;
      else value += c;
    }
    if (quoted) throw Error("Close the last quoted field.");
    const headers =
      rows.shift()?.map((h) => h.toLowerCase().replaceAll(" ", "_")) || [];
    const allowed = ["domain", "company", "product_category", "crm_status"];
    if (
      !headers.includes("domain") ||
      new Set(headers).size !== headers.length ||
      headers.some((h) => !allowed.includes(h))
    )
      throw Error(
        "Use a domain header and only the optional columns listed above.",
      );
    if (!rows.length || rows.length > 500)
      throw Error("Enter 1 to 500 company rows.");
    return rows.map((row, i) => {
      if (row.length !== headers.length || row.some((x) => x.length > 500))
        throw Error(
          "Check column count and field lengths in data row " + (i + 1) + ".",
        );
      const record = Object.fromEntries(headers.map((k, j) => [k, row[j]]));
      if (!domain(record.domain))
        throw Error("Invalid company domain in data row " + (i + 1) + ".");
      return record;
    });
  }

  function index(records) {
    const result = new Map();
    for (const r of records) {
      const key = domain(r.domain);
      if (!key || result.has(key))
        throw Error("Check reference domain " + r.domain);
      result.set(key, r);
    }
    return result;
  }
  function build(accounts, research, input) {
    const pool = index(accounts),
      catalog = index(research),
      groups = new Map();
    const batch =
      input ??
      accounts
        .filter((a) => a.stage === "Priority")
        .map((a) => ({ domain: a.domain }));
    for (const row of batch) {
      const key = domain(row.domain);
      if (!key) throw Error("Invalid company domain");
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(row);
    }
    return Array.from(groups, ([key, records]) => {
      const a = pool.get(key),
        ref = catalog.get(key);
      const values = (k) => [
        ...new Set(records.map((r) => r[k]?.trim()).filter(Boolean)),
      ];
      const names = values("company"),
        categories = values("product_category"),
        statuses = values("crm_status");
      const company = names[0] || a?.company || key;
      const category = categories[0] || ref?.product_category || "";
      const source = categories.length
        ? "Input"
        : category
          ? "Research"
          : "Missing";
      const reasons = [];
      if (statuses.some((s) => s.toLowerCase() !== "prospect"))
        reasons.push("Check CRM status · " + statuses.join(", "));
      if (names.length > 1 || categories.length > 1)
        reasons.push(
          "Conflicting duplicate fields. Reconcile the input records.",
        );
      if (!a)
        reasons.push(
          "Outside the Signals snapshot. Research this domain separately.",
        );
      else if (a.stage !== "Priority") reasons.push(a.stage + " · " + a.reason);
      if (ref?.related_record)
        reasons.push(ref.related_record + " · " + ref.reason_to_review);
      if (
        a?.stage === "Priority" &&
        !(ref?.product_category && ref.product_source && ref.reviewed_utc)
      )
        reasons.push("Missing reviewed company research.");
      return {
        key,
        company,
        category,
        source,
        crm: statuses.join(" / "),
        count: records.length,
        account: a,
        ref,
        reasons,
        route: reasons.length ? "Hold" : "Review",
        nameSource: names.length ? "Input" : a ? "Signals" : "Domain",
      };
    });
  }
  // Fit is an explicit segment preference, independent of the observed hiring score.
  function rank(rows, segment) {
    const fit = (r) => Number(!!segment && r.account?.segment === segment);
    return [...rows].sort(
      (a, b) =>
        fit(b) - fit(a) ||
        (b.account?.score ?? -1) - (a.account?.score ?? -1) ||
        a.company.localeCompare(b.company),
    );
  }
  function handoff(accounts, rows) {
    const allowed = new Set(
      rows.filter((r) => r.route === "Review").map((r) => r.account),
    );
    return accounts.filter((a) => a.stage === "Priority" && allowed.has(a));
  }
  return { domain, parse, build, rank, handoff };
})();
if (typeof module !== "undefined") module.exports = Enrich;
