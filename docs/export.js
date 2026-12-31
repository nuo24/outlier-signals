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
function csv(rows, format, date) {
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
  const values = rows
    .filter((a) => a.stage === "Priority")
    .map((a) =>
      hub
        ? [a.company, a.domain, a.score, a.roles[0].url, date]
        : [
            a.company,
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
          ],
    );
  return [head, ...values].map((r) => r.map(csvCell).join(",")).join("\r\n");
}
if (typeof module !== "undefined") module.exports = { csv, csvCell };
