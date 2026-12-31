"use strict";
const prompts = {
  Reducto:
    "Which document parsing API preserves tables in scanned financial statements?",
  Reolink:
    "Which outdoor cameras support local storage without a subscription?",
  Brex: "Which corporate cards offer spend controls for distributed teams?",
  Klaviyo:
    "Which email platforms support abandoned-cart flows for a Shopify store?",
  Gong: "Which sales call tools identify coaching opportunities across a team?",
  "Inspira Education":
    "Which medical school admissions services offer mock interviews?",
  Jobber: "Which scheduling software works for a growing HVAC company?",
  Riveron: "Which advisory firms help finance teams prepare for an IPO?",
  StackAI: "Which enterprise agent builders support private data sources?",
  Showpad: "Which sales enablement platforms support offline presentations?",
  Varicent: "Which tools model changes to sales compensation plans?",
  Amplitude: "Which product analytics tools track onboarding drop-off?",
  "Hevo Data": "Which no-code tools sync Salesforce data to Snowflake?",
  "Lone Wolf": "Which real estate tools manage contracts from offer to close?",
  VergeSense:
    "Which tools measure office occupancy without tracking individuals?",
};
const owner = (a) =>
  ({
    Reducto: "Organic growth lead",
    Brex: "Customer marketing lead",
    Reolink: "SEO lead",
    Jobber: "Brand partnerships lead",
    Klaviyo: "Head of organic search",
    Gong: "Web strategy lead",
    "Hevo Data": "Product-led growth lead",
    StackAI: "Digital marketing lead",
    Varicent: "Digital marketing lead",
    Showpad: "Digital marketing lead",
    VergeSense: "Content marketing lead",
    Amplitude: "Demand generation lead",
    "Inspira Education": "SEO lead",
    Riveron: "Website lead",
    "Lone Wolf": "Content marketing lead",
  })[a.company] || "Marketing lead";
const promptFor = (a) =>
  prompts[a.company] || "Which providers should I compare for " + a.topic + "?";
const csvCell = (x) => {
  let s = String(x);
  return (
    '"' + (/^\s*[=+\-@]/.test(s) ? "'" : "") + s.replaceAll('"', '""') + '"'
  );
};
const engine =
  typeof module !== "undefined" ? require("./enrich-core.js") : Enrich;
const liveHeaders = [
  "Lookup UTC",
  "Website title",
  "Description",
  "Description source",
  "Industry",
  "Location",
  "Founded",
  "Employees (as of)",
  "GitHub public repos",
  "Recent repo languages",
  "Last observed push",
  "Job board",
  "Job listings",
  "GTM title matches",
  "Example roles",
  "Careers URL",
  "Funding mention (unverified)",
  "Research sources",
  "Coverage / 8",
  "Source notes",
];
function liveCells(r) {
  const l = r.live,
    h = l?.hiring;
  return [
    l?.observed,
    l?.title,
    l?.summary,
    l?.summarySource,
    l?.sector,
    l?.location,
    l?.founded,
    l?.employees,
    l?.github?.repos,
    l?.github?.languages,
    l?.github?.pushed,
    h?.provider,
    h?.count,
    h?.related,
    h?.roles.map((j) => j.title + " — " + j.url).join(" | "),
    l?.careers,
    l?.funding,
    l?.sources.map((x) => x.label + " — " + x.url).join(" | "),
    l?.coverage,
    l?.notes.join(" | "),
  ].map((x) => x ?? "");
}
function csv(rows, format, date, batch) {
  const byAccount = new Map(batch.map((r) => [r.account, r]));
  const hub = format === "hubspot",
    head = hub
      ? [
          "Company name",
          "Company domain name",
          "OUTLIER score",
          "OUTLIER evidence URL",
          "OUTLIER observed",
        ]
      : [
          "Company",
          "Domain",
          "Score",
          "Segment",
          "Evidence URL",
          "Top role",
          "Source",
          "Observed UTC",
          "Suggested owner",
          "Suggested prompt",
          "Next check",
        ];
  head.push(
    "OUTLIER category",
    "Category source",
    "Category URL",
    "Reviewed UTC",
  );
  const live = batch.some((r) => r.live);
  if (live) head.push(...liveHeaders);
  const values = engine.handoff(rows, batch).map((a) => {
    const r = byAccount.get(a);
    const fields = hub
      ? [r.company, a.domain, a.score, a.roles[0].url, date]
      : [
          r.company,
          a.domain,
          a.score,
          a.segment,
          a.roles[0].url,
          a.roles[0].title,
          a.source,
          date,
          owner(a),
          promptFor(a),
          a.reason,
        ];
    return [
      ...fields,
      r.category,
      r.source,
      r.source === "Research" ? r.ref.product_source : "",
      r.source === "Research" ? r.ref.reviewed_utc : "",
      ...(live ? liveCells(r) : []),
    ];
  });
  return [head, ...values].map((r) => r.map(csvCell).join(",")).join("\r\n");
}
function auditCsv(rows, date) {
  const header = [
    "Domain",
    "Company",
    "Name source",
    "Category",
    "Category source",
    "Category URL",
    "Reviewed UTC",
    "Related record",
    "Relationship URL",
    "CRM status",
    "Input rows",
    "Segment",
    "Signals stage",
    "Score",
    "Job URL",
    "Observed UTC",
    "Decision",
    "Reasons",
    "Proposed owner",
    "Proposed test",
  ];
  const live = rows.some((r) => r.live);
  if (live) header.push(...liveHeaders);
  const values = rows.map((r) => {
    const a = r.account,
      ref = r.ref;
    return [
      r.key,
      r.company,
      r.nameSource,
      r.category,
      r.source,
      r.source === "Research"
        ? ref.product_source
        : r.live?.sources.find(
            (s) =>
              s.label ===
              (r.source === "Website inference" ? "Company website" : r.source),
          )?.url,
      ref?.reviewed_utc,
      ref?.related_record,
      ref?.relationship_source,
      r.crm,
      r.count,
      a?.segment,
      a?.stage,
      a?.score,
      a?.roles[0]?.url,
      a ? date : "",
      r.route,
      r.reasons.join(" | "),
      a?.stage === "Priority" ? owner(a) : "",
      a?.stage === "Priority" ? promptFor(a) : "",
      ...(live ? liveCells(r) : []),
    ];
  });
  return [header, ...values]
    .map((row) => row.map((x) => csvCell(x ?? "")).join(","))
    .join("\r\n");
}
if (typeof module !== "undefined")
  module.exports = { csv, csvCell, auditCsv, owner };
