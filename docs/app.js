"use strict";
const $ = (id) => document.getElementById(id);
const data = window.SIGNALS,
  accounts = data.accounts,
  counts = data.counts;
const esc = (x) =>
  String(x).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const link = (url, name) =>
  /^https:\/\//.test(url)
    ? `<a class="rolelink" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(name)} ${icon("arrow")}</a>`
    : esc(name);
const paths = {
  arrow: "M6 18 18 6M6 6h12v12",
  play: "M6 4 19 12 6 20Z",
  find: "M21 21l-5-5M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0",
  down: "M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4",
  copy: "M9 9h11v12H9zM15 6V3H4v12h2",
};
function icon(name) {
  return `<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linejoin="round" stroke-linecap="round"><path d="${paths[name]}"/></svg>`;
}
document
  .querySelectorAll("[data-i]")
  .forEach((i) => (i.outerHTML = icon(i.dataset.i)));
const date = data.observed.slice(0, 10);
const stamp = new Date(data.observed).toLocaleDateString("en-US", {
  month: "short",
  year: "numeric",
  day: "numeric",
  timeZone: "UTC",
});
const signal = accounts.filter((a) => a.roles.length),
  eligible = (a) => a.stage === "Priority";
const defaultBatch = Enrich.build(accounts, window.RESEARCH);
let batch = defaultBatch;
const held = signal.filter((a) => a.stage === "Held");
const sum = (k) => accounts.reduce((n, a) => n + k(a), 0);
const broad = sum((a) => Number(a.broad)),
  duplicates = sum((a) => a.collapsed),
  distinct = sum((a) => a.roles.length);
const stats = [
  [data.postings.toLocaleString("en-US"), "Job postings"],
  [accounts.length - (counts.Unavailable || 0), "Boards read"],
  [signal.length, "With signals"],
  [counts.Priority || 0, "Priority accounts"],
];
$("stats").innerHTML = stats
  .map(([x, n]) => `<div><b>${x}</b><span>${n}</span></div>`)
  .join("");
$("date").textContent =
  "Snapshot · " +
  stamp +
  (counts.Unavailable ? " · " + counts.Unavailable + " failed" : "");
const colors = [
  "#3949aa",
  "#ba5325",
  "#0d6d62",
  "#2268c4",
  "#6f48aa",
  "#125443",
  "#824451",
  "#31444d",
];
const palette = {
  Reducto: "#252b31",
  Klaviyo: "#202020",
  Reolink: "#1472d2",
  "Inspira Education": "#6946ae",
  Brex: "#dd4e1c",
  Gong: "#7338bd",
  Jobber: "#126854",
  DoorDash: "#dc3514",
  Replit: "#cc4813",
  StackAI: "#2b3658",
};
function symbol(a) {
  const c = palette[a.company] || colors[accounts.indexOf(a) % colors.length];
  return `<span aria-hidden="true" class="symbol" style="--tone:${c}">${esc(a.company[0])}</span>`;
}
const filters = ["Priority", "Watch", "Held", "All"];
let filter = "Priority",
  page = 0,
  sort = "score",
  selected,
  visible = [],
  step = -1;
const rows = 7;
function match(a) {
  const q = $("query").value.trim().toLowerCase(),
    src = $("source").value;
  return (
    (!src || a.source === src) &&
    [a.company, a.domain, a.segment, a.topic, ...a.roles.map((r) => r.title)]
      .join(" ")
      .toLowerCase()
      .includes(q)
  );
}
function render() {
  const pool = accounts.filter(match);
  const group = (f) => pool.filter((a) => f === "All" || a.stage === f);
  $("tabs").innerHTML = filters
    .map(
      (f) =>
        `<button data-filter="${f}" aria-pressed="${f === filter}">${f}<b>${group(f).length}</b></button>`,
    )
    .join("");
  visible = group(filter);
  const az = (a, b) => a.company.localeCompare(b.company);
  visible.sort(
    {
      score: (a, b) => b.score - a.score || az(a, b),
      low: (a, b) => a.score - b.score || az(a, b),
      name: az,
      reverse: (a, b) => az(b, a),
    }[sort],
  );
  $("sortName").textContent =
    "Company" + (sort === "name" ? " ↑" : sort === "reverse" ? " ↓" : "");
  $("sortScore").textContent =
    "Score" + (sort === "low" ? " ↑" : sort === "score" ? " ↓" : "");
  const subset = visible.slice(page * rows, page * rows + rows);
  if (!subset.includes(selected)) selected = subset[0];
  $("list").innerHTML =
    subset
      .map((a) => {
        const role = a.roles[0]?.title || a.baseline?.title || a.reason;
        return `<button class="row cols" data-row="${accounts.indexOf(a)}" aria-pressed="${a === selected}">
      <span class="brand">${symbol(a)}<span><strong>${esc(a.company)}</strong><small>${esc(a.domain)}</small></span></span>
      <span class="signal"><strong title="${esc(role)}">${esc(role)}</strong><small>${a.source} · ${filter === "All" ? a.stage : a.roles.length + " distinct role" + (a.roles.length === 1 ? "" : "s")}</small></span>
      <span class="score"><i style="--v:${a.score}%"></i>${a.stage === "Unavailable" ? "—" : a.score}</span></button>`;
      })
      .join("") ||
    '<div class="blank">No matching accounts. <button data-reset>Clear filters</button></div>';
  $("paging").innerHTML =
    `<span>${visible.length ? page * rows + 1 : 0}–${page * rows + subset.length} of ${visible.length} accounts</span><div class="actions"><button data-page="-1" ${page ? "" : "disabled"}>Previous</button><button data-page="1" ${(page + 1) * rows >= visible.length ? "disabled" : ""}>Next</button></div>`;
  $("save").disabled = !Enrich.handoff(visible, batch).length;
  $("save").title = "Export accounts marked Review in Enrich";
  detail();
}
function reset(f = "Priority") {
  $("query").value = "";
  $("source").value = "";
  filter = f;
  sort = "score";
  page = 0;
  selected = null;
  render();
}
const hypothesis = (a) =>
  a.flags[3]
    ? "Compare brand mentions and cited domains across answer engines. Check which sources the team already tracks."
    : "Ask the marketing lead who owns the baseline for AI search visibility.";
const brief = (a) =>
  [
    a.company + " · " + a.stage + " · " + a.score + "/100 · " + date,
    a.reason,
    ...a.roles.map((r) => r.title + " — " + r.url),
    ...(eligible(a)
      ? [
          "Suggested owner — " + owner(a),
          "Suggested prompt — " + promptFor(a),
          hypothesis(a),
        ]
      : []),
    "Hiring evidence only. Verify existing account ownership and live roles.",
  ].join("\n");
function detail() {
  const a = selected;
  if (!a) {
    $("detail").innerHTML =
      "<p>Select a matching company to read its evidence.</p>";
    return;
  }
  const top = a.roles[0],
    quote = esc(top?.excerpt || "").replace(
      /(answer engines?|AEO|GEO\b|AI (?:visibility|discovery|search|overviews)|citations?)/gi,
      "<mark>$1</mark>",
    );
  const tags = ["AI search", "Dedicated title", "Ownership", "Measurement"];
  $("detail").innerHTML =
    `<div class="line"><div class="eyebrow">Account brief</div><span class="badge" data-state="${a.stage}">${a.stage}</span></div>
    <div class="company">${symbol(a)}<div class="accountName"><h2>${esc(a.company)}</h2><small>${esc(a.segment)} · ${esc(a.domain)}</small></div>
    <div class="ring" style="--v:${a.score}%"><b>${a.stage === "Unavailable" ? "—" : a.score}<em>/100</em></b></div></div>
    <details id="breakdown"><summary>How this score adds up</summary>${data.rules.map(([label, n], i) => `<div class="line"><span>${esc(label)}</span><b>+${a.flags[i] ? n : 0}</b></div>`).join("")}<p>Each factor counts once across the company. The score measures hiring evidence. Buying intent is unknown.</p></details>
    ${!eligible(a) ? `<div class="section ask"><div class="eyebrow">Routing decision</div><p>${esc(a.reason)}</p>${a.exclude ? link(a.exclude, "See customer evidence") : ""}</div>` : ""}
    <div class="section"><div class="eyebrow">Hiring evidence · ${a.source}</div>
    ${
      a.roles
        .map(
          (r, i) =>
            link(r.url, r.title) +
            `<p class="factors">${tags.filter((_, k) => r.flags[k]).join(" · ")}${r.vendor ? " · Vendor mention" : ""}</p>` +
            (!i && quote ? `<blockquote>…${quote}…</blockquote>` : ""),
        )
        .join("") ||
      (a.baseline
        ? link(a.baseline.url, a.baseline.title) +
          "<p>Broad match only · " +
          esc(a.baseline.term) +
          "</p>"
        : link(a.feed, "Review public feed"))
    }
    ${a.collapsed ? `<p>${a.collapsed} repeat or near-duplicate posting${a.collapsed === 1 ? "" : "s"} merged.</p>` : ""}</div>
    ${eligible(a) ? `<div class="section ask"><div class="eyebrow">Proposed Profound test</div><p><strong>“${esc(promptFor(a))}”</strong></p><p>${esc(hypothesis(a))}</p><p>Suggested owner · <b>${esc(owner(a))}</b></p></div>` : ""}
    ${batch.some((r) => r.account === a) ? `<button class="copy enrichLink" data-enrich="${esc(a.domain)}">Enrich · ${batch.find((r) => r.account === a).route} →</button>` : ""}
    ${batch.some((r) => r.account === a) ? `<button class="copy" data-people="${esc(a.domain)}">Find decision-makers →</button>` : ""}
    <button class="copy" id="copy">${icon("copy")} Copy brief</button><button class="copy back" id="back">↑ Back to accounts</button>`;
}
function showDetail() {
  if (matchMedia("(max-width:900px)").matches)
    $("detail").scrollIntoView({ block: "start" });
}
let timer;
function toast(s) {
  $("message").textContent = s;
  clearTimeout(timer);
  timer = setTimeout(() => ($("message").textContent = ""), 3500);
}
document.addEventListener("click", async (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  if (b.dataset.row) {
    selected = accounts[+b.dataset.row];
    document
      .querySelectorAll(".row")
      .forEach((r) => r.setAttribute("aria-pressed", String(r === b)));
    detail();
    showDetail();
  }
  if (b.dataset.filter) {
    filter = b.dataset.filter;
    page = 0;
    render();
    document
      .querySelector('[data-filter=\"' + filter + '\"]')
      .focus({ preventScroll: true });
  }
  if (b.dataset.page) {
    page += Number(b.dataset.page);
    render();
    $("tabs").scrollIntoView({ block: "nearest" });
  }
  if (b.hasAttribute("data-reset")) reset("All");
  if (b.id === "back") $("tabs").scrollIntoView();
  if (b.id === "copy") {
    try {
      await navigator.clipboard.writeText(brief(selected));
      toast("Brief copied");
    } catch {
      const text = document.createElement("textarea");
      text.value = brief(selected);
      b.replaceWith(text);
      text.select();
      toast("Copy the selected brief");
    }
  }
});
["query", "source"].forEach(
  (id) =>
    ($(id).oninput = () => {
      page = 0;
      render();
    }),
);
$("sortName").onclick = () => {
  sort = sort === "name" ? "reverse" : "name";
  page = 0;
  render();
};
$("sortScore").onclick = () => {
  sort = sort === "score" ? "low" : "score";
  page = 0;
  render();
};
$("format").onchange = () => {
  $("mapping").textContent =
    $("format").value === "hubspot"
      ? "Match by company domain name. Map the additional research columns to custom properties or skip them. Check existing companies before import."
      : "Import as a new Clay table. Match on Domain and review sources before enabling any paid enrichment.";
};
let exportRows = [];
function openExport(list) {
  exportRows = Enrich.handoff(list, batch);
  $("total").textContent =
    exportRows.length +
    " accounts marked Review in Enrich. Holds and records outside the active batch are excluded.";
  $("format").onchange();
  $("exportBox").showModal();
}
$("save").onclick = () => openExport(visible);
function saveFile(text, f) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([text], { type: "text/csv;charset=utf-8" }),
  );
  a.download = "outlier-" + f + "-" + date + ".csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}
$("download").onclick = () => {
  const f = $("format").value;
  saveFile(csv(exportRows, f, date, batch), f);
  $("exportBox").close();
};
const steps = [
  [
    "Reducto",
    "Start with a hiring decision",
    "Open the SEO/GEO Manager posting. The team describes responsibility for discovery across search and answer engines.",
  ],
  [
    "Inspira Education",
    "Check for duplicate demand",
    "Six differently titled postings share similar descriptions. They contribute one role to the score.",
  ],
  [
    "Figma",
    "Reject ambiguous keywords",
    "A geographic holdout test mentions “geo.” That alone says nothing about generative engine optimization.",
  ],
  [
    "DoorDash",
    "Separate evidence from eligibility",
    "A posting names Profound. Even a high score goes on hold until someone checks the relationship.",
  ],
  [
    "Klaviyo",
    "Plan the next experiment",
    "Try the proposed prompt, check cited sources and compare against a baseline. Export priority accounts for review.",
  ],
].filter(
  ([name]) => date === "2026-12-31" && accounts.some((a) => a.company === name),
);
function guide(n) {
  step = n;
  $("guide").hidden = n < 0 || n >= steps.length;
  if ($("guide").hidden) {
    reset();
    return;
  }
  const [company, title, body] = steps[n];
  reset("All");
  $("query").value = company;
  render();
  $("guide").innerHTML =
    `<div><strong>${n + 1} / ${steps.length} &nbsp; ${title}</strong><p>${body}</p></div><button id="end">Exit</button>${n ? '<button id="prev">Back</button>' : ""}<button class="dark" id="next">${n === steps.length - 1 ? "Finish" : "Next →"}</button>`;
  $("end").onclick = () => guide(-1);
  $("next").onclick = () => guide(n + 1);
  if (n) $("prev").onclick = () => guide(n - 1);
  $("guide").scrollIntoView({ block: "start" });
}
$("tour").onclick = () => guide(0);
$("tour").hidden = !steps.length;

function bars(items) {
  return (
    '<div class="bars">' +
    items
      .map(
        ([label, n]) =>
          `<div><span style="background:none;height:auto">${label}</span><span style="--v:${(100 * n) / accounts.length}%"></span><b>${n}</b></div>`,
      )
      .join("") +
    "</div>"
  );
}
$("study").innerHTML =
  `<div class="eyebrow">Field study 01 &nbsp; / &nbsp; Nathan Okolo</div>
<h2>Who owns AI search at the next account?</h2>
<p>A rep selling AI search analytics has limited research time. I built OUTLIER Signals to decide which companies deserve a closer look and which should stay out of a prospect list. I used Profound as an independent example because its <a href="https://www.tryprofound.com/customers/ramp">Ramp case study</a> ties a specific buyer question to a measurable change in answer visibility.</p>
<p><a href="signals.mp4">Watch the 60-second project overview ↗</a></p>
<h3>How the list changed</h3>
<p>On ${stamp}, the pipeline read ${data.postings.toLocaleString("en-US")} postings from a handpicked list of ${accounts.length} companies. I deliberately included likely matches, agencies and known customer examples. This sample cannot estimate market adoption.</p>
${bars([
  ["Companies tracked", accounts.length],
  ["Broad keyword match", broad],
  ["Direct evidence", signal.length],
  ["After holds", signal.length - held.length],
  ["Priority review", counts.Priority || 0],
])}
<p>${duplicates + distinct} matching postings became ${distinct} distinct role records after deduplication. ${held.length} of the ${signal.length} companies with direct evidence were held for a relationship or agency check. ${counts.Watch || 0} fell below the review threshold. The final list contains ${Math.round(100 * (1 - (counts.Priority || 0) / Math.max(broad, 1)))}% fewer accounts than the broad keyword list. This measures review volume. No conversion lift or time savings have been measured.</p>
<h3>What happened after scoring?</h3>
<p><a href="#enrich">OUTLIER Enrich</a> matched all 15 priority domains to product research. Four needed another check. For example, the hiring signal belongs to Brex, but the Capital One acquisition raises an account ownership question. That leaves 11 companies for CRM review.</p>
<h3>Three decisions from the December 31 pilot</h3>
<p><strong>Reducto · Review.</strong> A dedicated search hire and a content role both reference AI discovery. Start with a question about parsing complex tables. Compare which developer docs, review sites and vendors get cited.</p>
<p><strong>DoorDash · Hold.</strong> A role names Profound among several platforms. That warrants checking the CRM before any outreach. It does not establish a customer relationship.</p>
<p><strong>Figma · Exclude.</strong> A marketing role mentions geographic tests. Counting “geo” without context would send the wrong signal to sales.</p>
<h3>Run a small visibility test for Reducto</h3>
<p><a href="pilot.csv" download>Download the nine-row worksheet</a> for three unbranded prompts across ChatGPT, Gemini and Perplexity. Record whether each answer mentions Reducto and whether it cites reducto.ai. The two can differ. Leave unobserved answers blank. Run <a href="https://github.com/nuo24/outlier-signals/blob/main/pilot.py">pilot.py</a> on the completed file to compute both rates. This pilot has no recorded results.</p>
<h3>How I would validate this with a GTM team</h3>
<p>Blind two reviewers to the scores. Have each label all ${accounts.length} accounts for explicit ownership, a measurable objective and an existing relationship. Resolve disagreements, then compare precision at 10 and missed relevant accounts against the broad baseline. Time both review workflows on a fresh sample. Measure meetings only after an authorized outreach pilot.</p>
<p><a href="#explorer">Explore the accounts →</a> &nbsp; <a href="#method">Inspect the scoring rules →</a></p>`;
$("method").innerHTML =
  `<div class="eyebrow">Method &nbsp; / &nbsp; version ${data.version}</div>
<h2>How a job posting becomes an account brief</h2>
<p>Read public feeds → match relevant roles → merge repeats → score each company → check holds → review a CSV.</p>
<h3>1. Look for a specific objective</h3>
<p>The broad comparison looks for SEO, GEO, AEO, ChatGPT and related terms in marketing, content, growth and web roles. The focused rule looks for answer engine optimization (AEO), AI visibility and related phrases. GEO needs search context. The featured excerpts come from the postings, with spacing normalized. Listings may change or close.</p>
<h3>2. Combine evidence once per account</h3>
<p>Repeated titles within a company merge. For longer descriptions, the pipeline also compares sets of four-word phrases and merges variants with at least 85% Jaccard similarity. It keeps the strongest example. Distinct descriptions may still describe one opening.</p>
${data.rules.map(([name, n]) => `<div class="line"><span>${esc(name)}</span><b>+${n}</b></div>`).join("")}
<p>Ownership and measurement terms must be within 145 characters on either side of a matched phrase, or in the first 290 characters for a title-only match. A reviewer should confirm what each verb refers to. Each factor contributes once. Weights are judgment calls.</p>
<h3>3. Test the review threshold</h3>
<p>Public customer examples, references to Profound and agencies stay on hold regardless of score. The customer list is partial. Check current CRM ownership before import.</p>
<label class="line" for="threshold">Minimum score <b id="thresholdVal"></b></label>
<input type="range" min="40" max="100" step="5" value="${data.threshold}" id="threshold">
<p id="simulation" aria-live="polite"></p><p>This simulation leaves the published queue and export unchanged.</p>
<h3>4. Enrich and check ownership</h3>
<p>Enrich matches normalized domains exactly, keeps the first supplied value and fills gaps from the reviewed catalog and Signals. The segment selector ranks a preferred market first, then sorts by hiring evidence. It never changes a score. A missing reference, a non-priority signal, conflicting duplicates, a CRM restriction or a flagged relationship blocks handoff. Review still requires checking live sources and the CRM.</p>
<p>Adapted from <a href="https://github.com/graphed-inc/marketing-skills/tree/main/skills">Graphed’s MIT-licensed skills</a>. The initial CSV match happens locally. Live research checks website descriptions, public job boards, Wikidata and GitHub. Counts of GTM-related job titles are broad keyword matches. These never change the original Signals score. Field coverage counts the site title, summary, category, founding year, location, dated employee count, GitHub organization and job feed. It measures completeness only. Website categories are inferred from text. Verify them and any funding mentions at the linked sources. The audit contains every filtered decision, including any company data you entered.</p>
<h3>5. Trace the snapshot</h3>
<p>Captured ${date} UTC. Each board runs through a read-only adapter. A failed request is logged separately. The snapshot includes no personal contacts or sales activity.</p>
${["Ashby", "Greenhouse", "Lever"].map((src) => `<div class="line"><span>${src} · ${accounts.filter((a) => a.source === src && a.stage !== "Unavailable").length} boards read</span><b>${sum((a) => (a.source === src ? a.count : 0))} jobs</b></div>`).join("")}
<p>Sources &nbsp; <a href="https://developers.ashbyhq.com/docs/public-job-posting-api">Ashby</a> · <a href="https://developers.greenhouse.io/job-board.html">Greenhouse</a> · <a href="https://github.com/lever/postings-api">Lever</a> · <a href="https://www.tryprofound.com/customers">Customer stories</a> · <a href="https://github.com/nuo24/outlier-signals/blob/main/accounts.csv">Watchlist</a></p>
<p>Proposed prompts are examples. This demo makes no calls to Profound and has no access to its CRM. Read the <a href="#study">case study</a>.</p>`;
$("threshold").oninput = () => {
  const t = +$("threshold").value;
  $("thresholdVal").textContent = t + " / 100";
  const n = signal.filter((a) => a.stage !== "Held" && a.score >= t).length;
  $("simulation").textContent =
    n +
    " priority accounts, " +
    (signal.length - held.length - n) +
    " on watch and " +
    held.length +
    " held among companies with signals.";
};
$("threshold").oninput();
function navigate() {
  const active = ["enrich", "people", "creative", "study", "method"].includes(
    location.hash.slice(1),
  )
    ? location.hash.slice(1)
    : "explorer";
  for (const id of ["explorer", "enrich", "creative", "study", "method"])
    $(id).hidden = id !== (active === "people" ? "enrich" : active);
  document
    .querySelectorAll(".navlinks a")
    .forEach((el) =>
      el.hash === "#" + active
        ? el.setAttribute("aria-current", "page")
        : el.removeAttribute("aria-current"),
    );
  window.scrollTo(0, 0);
}
window.addEventListener("hashchange", navigate);
render();
navigate();
