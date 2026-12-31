"use strict";
// Free, keyless adapters. Imported CRM data never enters a provider request.
const Live = (() => {
  const engine =
    typeof module !== "undefined" ? require("./enrich-core") : Enrich;
  const hints = {
    "tryprofound.com": [
      "Profound",
      "https://api.ashbyhq.com/posting-api/job-board/Profound",
    ],
    "stripe.com": [
      "Stripe",
      "https://boards-api.greenhouse.io/v1/boards/stripe/jobs",
    ],
  };
  const clean = (v, n = 220) =>
    typeof v === "string"
      ? v
          .replace(/[\u0000-\u001f\s]+/g, " ")
          .trim()
          .slice(0, n)
      : "";
  function host(value) {
    if (typeof value !== "string") return "";
    const key = engine.domain(value);
    if (
      !key ||
      /(?:^|\.)(?:localhost|local|example|invalid|test|internal|home|arpa|onion|lan|corp|localdomain|nip\.io|sslip\.io)$/.test(
        key,
      )
    )
      return "";
    return key;
  }
  function safe(url) {
    try {
      const u = new URL(url);
      if (
        u.protocol !== "https:" ||
        u.port ||
        u.username ||
        u.password ||
        !host(u.hostname)
      )
        return "";
      return u.href;
    } catch {
      return "";
    }
  }
  const wd = (params) =>
    "https://www.wikidata.org/w/api.php?" +
    new URLSearchParams({ ...params, format: "json", origin: "*" });
  const cache = new Map(),
    limited = new Set();
  let nextReader = 0;
  async function request(url, signal, text = false) {
    signal?.throwIfAborted();
    if (cache.has(url) && Date.now() - cache.get(url).at < 600000)
      return cache.get(url).data;
    const provider = new URL(url).hostname;
    if (limited.has(provider))
      throw Error("Rate limit reached in this session");
    if (provider === "r.jina.ai") {
      const slot = Math.max(Date.now(), nextReader);
      nextReader = slot + 3100;
      if (slot > Date.now())
        await new Promise((ok) => setTimeout(ok, slot - Date.now()));
      signal?.throwIfAborted();
    }
    const timeout = new AbortController(),
      abort = () => timeout.abort();
    signal?.addEventListener("abort", abort, { once: true });
    const timer = setTimeout(abort, provider === "r.jina.ai" ? 20000 : 10500);
    try {
      const res = await fetch(url, {
        headers: { Accept: "application/json" },
        credentials: "omit",
        referrerPolicy: "no-referrer",
        signal: timeout.signal,
        redirect: "error",
      });
      if (res.status === 429) limited.add(provider);
      if (!res.ok) throw Error("HTTP " + res.status);
      const reader = res.body.getReader(),
        decoder = new TextDecoder();
      let size = 0,
        raw = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.length;
        if (size > 12000000) {
          await reader.cancel();
          throw Error("Response too large");
        }
        raw += decoder.decode(value, { stream: true });
      }
      raw += decoder.decode();
      const data =
        text && !raw.trimStart().startsWith("{") ? raw : JSON.parse(raw);
      if (size < 250000) {
        if (cache.size >= 75) cache.delete(cache.keys().next().value);
        cache.set(url, { data, at: Date.now() });
      }
      return data;
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", abort);
    }
  }

  function create(load = request) {
    async function entities(query, signal) {
      const hits = await load(
        wd({
          action: "wbsearchentities",
          search: query,
          language: "en",
          limit: 6,
        }),
        signal,
      );
      const ids = hits.search
        .map((x) => x.id)
        .filter((id) => /^Q\d+$/.test(id));
      if (!ids.length) return [];
      const records = await load(
        wd({
          action: "wbgetentities",
          ids: ids.join("|"),
          props: "claims|labels|descriptions",
          languages: "en",
        }),
        signal,
      );
      return Object.values(records.entities).flatMap((x) => {
        const claims = (p) =>
          (x.claims?.[p] || []).filter(
            (c) => c.rank !== "deprecated" && c.mainsnak?.datavalue,
          );
        const val = (c) => c?.mainsnak.datavalue.value;
        const first = (p) => val(claims(p)[0]);
        const date = (c) =>
          c?.qualifiers?.P585?.[0]?.datavalue?.value?.time?.match(
            /^\+(\d{4})/,
          )?.[1];
        const employees = claims("P1128")
          .filter(date)
          .sort((a, b) => Number(date(b)) - Number(date(a)))[0];
        return claims("P856")
          .map((c) => ({
            domain: host(val(c)),
            company: clean(x.labels?.en?.value, 85),
            description: clean(x.descriptions?.en?.value),
            url: "https://www.wikidata.org/wiki/" + x.id,
            founded: first("P571")?.time?.match(/^\+(\d{4})/)?.[1],
            employees: employees
              ? val(employees).amount.replace(/^\+/, "") +
                " (" +
                date(employees) +
                ")"
              : "",
            city: first("P159")?.id,
            chiefs: claims("P169")
              .filter((c) => !c.qualifiers?.P582)
              .map((c) => val(c)?.id)
              .filter((x) => /^Q\d+$/.test(x))
              .slice(0, 2),
            industry: first("P452")?.id,
            country: first("P17")?.id,
          }))
          .filter((r) => r.domain && r.company);
      });
    }
    async function lookup(query, accounts = [], signal) {
      const q = clean(query, 80);
      if (q.length < 2 || /[@\/\\?#:]/.test(q))
        throw Error("Enter a public company name or a domain.");
      const results = new Map();
      function add(name, domain, via) {
        const key = host(domain);
        if (!key || !name || results.has(key)) return;
        results.set(key, { company: clean(name, 70), domain: key, via });
      }
      for (const [d, [name]] of Object.entries(hints))
        if (name.toLowerCase().includes(q.toLowerCase()))
          add(name, d, "Signals");
      for (const a of accounts)
        if (a.company.toLowerCase().includes(q.toLowerCase()))
          add(a.company, a.domain, "Signals");
      const [wiki, other] = await Promise.all([
        entities(q, signal).catch(() => []),
        load(
          "https://autocomplete.clearbit.com/v1/companies/suggest?query=" +
            encodeURIComponent(q),
          signal,
        ).catch(() => []),
      ]);
      for (const r of wiki) add(r.company, r.domain, "Wikidata");
      if (Array.isArray(other))
        for (const r of other) add(r.name, r.domain, "Clearbit");
      return [...results.values()].slice(0, 8);
    }
    async function research(domain, { signal, feed } = {}) {
      const key = host(domain);
      if (!key) throw Error("Use a public company domain.");
      const site = "https://" + key + "/",
        hint = hints[key],
        slug = key.split(".")[0];
      const result = {
        domain: key,
        observed: new Date().toISOString(),
        sources: [],
        notes: [],
      };
      async function attempt(label, fn) {
        try {
          return await fn();
        } catch (err) {
          signal?.throwIfAborted();
          result.notes.push(
            label +
              " · " +
              (/^(HTTP \d+|Rate limit|Response too large)/.test(err.message)
                ? err.message
                : "unavailable or timed out"),
          );
        }
      }
      const page = await attempt("Reader", async () =>
        parsePage(key, await load("https://r.jina.ai/" + site, signal, true)),
      );
      if (page?.mismatch) {
        result.notes.push(
          "Website redirected to another domain. Confirm identity.",
        );
        result.mismatch = true;
      }
      let web = page?.title ? page : null;
      if (!web && !result.mismatch) {
        web = await attempt("Microlink", async () => {
          const { data } = await load(
            "https://api.microlink.io/?url=" + encodeURIComponent(site),
            signal,
          );
          if (host(data?.url) !== key || !data?.title || blocked(data.title))
            throw Error("No match");
          return {
            title: clean(data.title),
            description: clean(data.description),
            name: clean(data.publisher, 75),
            url: site,
          };
        });
      }
      if (web) {
        result.sources.push({ label: "Company website", url: web.url });
        result.title = web.title;
        result.summary = web.description;
        result.company = web.name;
        result.funding = web.funding;
        result.careers = web.careers;
        result.category = category(
          [web.title, web.description, web.context].join(" "),
        );
      }
      const term = hint?.[0] || web?.name || slug;
      const org = web?.org || slug;
      const endpoint = boardUrl(feed) || boardUrl(hint?.[1]) || web?.board;
      const [wiki, github, hiring] = await Promise.all([
        attempt("Wikidata", async () => {
          const matches = (await entities(term, signal)).filter(
            (x) => x.domain === key,
          );
          if (matches.length !== 1) return;
          const x = matches[0],
            ids = [x.city, x.country, x.industry, ...x.chiefs].filter((s) =>
              /^Q\d+$/.test(s),
            );
          if (ids.length) {
            const labels = await attempt("Location labels", () =>
              load(
                wd({
                  action: "wbgetentities",
                  ids: ids.join("|"),
                  props: "labels",
                  languages: "en",
                }),
                signal,
              ),
            );
            const label = (id) =>
              clean(labels?.entities?.[id]?.labels?.en?.value, 85);
            x.location = [
              ...new Set([label(x.city), label(x.country)].filter(Boolean)),
            ].join(", ");
            x.sector = label(x.industry);
            x.executives = x.chiefs
              .map((id) => ({ name: label(id), title: "CEO", url: x.url }))
              .filter((p) => p.name);
          }
          return x;
        }),
        /^[a-z0-9-]{1,39}$/i.test(org) &&
          attempt("GitHub", async () => {
            const g = await load("https://api.github.com/orgs/" + org, signal);
            if (host(g.blog) !== key || g.type !== "Organization") return;
            const recent = await attempt("GitHub repositories", async () => {
              const repos = await load(
                "https://api.github.com/orgs/" +
                  org +
                  "/repos?sort=pushed&direction=desc&per_page=20",
                signal,
              );
              const originals = repos.filter((r) => !r.fork && !r.archived);
              return {
                languages: [
                  ...new Set(
                    originals.map((r) => clean(r.language, 40)).filter(Boolean),
                  ),
                ]
                  .slice(0, 5)
                  .join(", "),
                pushed: clean(originals[0]?.pushed_at, 10),
              };
            });
            return {
              ...recent,
              url: "https://github.com/" + org,
              repos: g.public_repos,
              company: clean(g.name, 75),
              description: clean(g.description),
              location: clean(g.location, 85),
            };
          }),
        attempt("Job board", async () => {
          let url = endpoint;
          if (!url && web?.careers) {
            const careerPage = parsePage(
              key,
              await load("https://r.jina.ai/" + web.careers, signal, true),
            );
            url = careerPage?.board;
          }
          if (!url) return;
          const body = await load(url, signal);
          return jobs(url, body);
        }),
      ]);
      if (wiki) {
        result.sources.push({ label: "Wikidata", url: wiki.url });
        result.founded = wiki.founded;
        result.employees = wiki.employees;
        result.location = wiki.location;
        result.sector = wiki.sector;
        result.executives = wiki.executives;
      }
      if (github) {
        result.sources.push({ label: "GitHub", url: github.url });
        result.github = github;
      }
      if (hiring) {
        result.sources.push({
          label: hiring.provider + " jobs",
          url: hiring.url,
        });
        result.hiring = hiring;
      }
      result.company =
        hint?.[0] || web?.name || wiki?.company || github?.company || "";
      result.summary =
        result.summary || wiki?.description || github?.description || "";
      result.categorySource = result.category
        ? "Website inference"
        : wiki?.sector
          ? "Wikidata"
          : "";
      result.category = result.category || wiki?.sector || "";
      result.summarySource = web?.description
        ? "Company website"
        : wiki?.description
          ? "Wikidata"
          : github?.description
            ? "GitHub"
            : "";
      result.coverage = [
        result.title,
        result.summary,
        result.category,
        result.founded,
        result.location,
        result.employees,
        result.github,
        result.hiring,
      ].filter(Boolean).length;
      return result;
    }
    return { research, lookup };
  }
  function blocked(text) {
    return /access denied|just a moment|verify you are human|captcha|domain (?:is )?for sale|not found|robot check|attention required|security verification|forbidden|checking your browser/i.test(
      text,
    );
  }
  function boardUrl(value) {
    const url = safe(value);
    if (!url) return "";
    const { hostname: h, pathname: p } = new URL(url);
    const slug = p.split("/")[1];
    const valid = (s) => /^[\w-]{1,90}$/.test(s);
    if (h === "api.ashbyhq.com" && /^\/posting-api\/job-board\/[\w-]+$/.test(p))
      return "https://" + h + p;
    if (
      h === "boards-api.greenhouse.io" &&
      /^\/v1\/boards\/[\w-]+\/jobs$/.test(p)
    )
      return "https://" + h + p;
    if (h === "api.lever.co" && /^\/v0\/postings\/[\w-]+$/.test(p))
      return "https://" + h + p + "?mode=json";
    if (!valid(slug)) return "";
    if (h === "jobs.ashbyhq.com")
      return "https://api.ashbyhq.com/posting-api/job-board/" + slug;
    if (["boards.greenhouse.io", "job-boards.greenhouse.io"].includes(h))
      return "https://boards-api.greenhouse.io/v1/boards/" + slug + "/jobs";
    if (h === "jobs.lever.co")
      return "https://api.lever.co/v0/postings/" + slug + "?mode=json";
    return "";
  }
  function jobs(url, body) {
    const rows = (Array.isArray(body) ? body : body.jobs).filter(
      (j) => j.isListed !== false,
    );
    const relevant = rows.filter((j) =>
      /marketing|growth|\bgtm\b|go.to.market|demand gen|revops|revenue operations|\bseo\b/i.test(
        j.title || j.text,
      ),
    );
    const priority = (j) =>
      Number(
        /(marketing|growth|gtm|go.to.market) engineer/i.test(j.title || j.text),
      );
    relevant.sort((a, b) => priority(b) - priority(a));
    const provider = url.includes("ashbyhq")
      ? "Ashby"
      : url.includes("greenhouse")
        ? "Greenhouse"
        : "Lever";
    return {
      provider,
      url,
      count: rows.length,
      related: relevant.length,
      roles: relevant
        .map((j) => ({
          title: clean(j.title || j.text, 100),
          url: safe(j.jobUrl || j.hostedUrl || j.absolute_url),
        }))
        .filter((r) => r.url)
        .slice(0, 3),
    };
  }
  function category(text) {
    for (const [re, label] of [
      [
        /AI marketing|marketing platform|AI search|answer engine|marketing automation|AI marketer/i,
        "Marketing technology",
      ],
      [
        /payments?|financial infrastructure|banking|fintech|corporate cards/i,
        "Financial technology",
      ],
      [
        /data warehouse|postgres|database|data pipeline/i,
        "Data infrastructure",
      ],
      [
        /cybersecurity|identity management|cloud security|endpoint security/i,
        "Security",
      ],
      [
        /observability|developer platform|developers|deploy applications|software development/i,
        "Developer tools",
      ],
      [
        /\bCRM\b|go-to-market|sales intelligence|sales automation/i,
        "Sales technology",
      ],
      [/healthcare|medical|patient care/i, "Healthcare"],
      [
        /scheduling software|online bookings|appointment scheduling/i,
        "Scheduling software",
      ],
      [/ecommerce|e-commerce|online store|shopping cart/i, "Commerce"],
      [/analytics|business intelligence/i, "Analytics"],
      [
        /artificial intelligence|\bAI\b|language models/i,
        "Artificial intelligence",
      ],
    ])
      if (re.test(text)) return label;
    return "";
  }
  function parsePage(key, raw) {
    const data = raw?.data;
    const header = data ? "" : raw.split("Markdown Content:")[0].slice(0, 1800);
    const url = safe(
      data?.finalUrl ||
        data?.url ||
        header.match(/^Final URL: (.+)$/m)?.[1] ||
        header.match(/^URL Source: (.+)$/m)?.[1],
    );
    if (!url || data?.httpStatus >= 400) return;
    if (host(url) !== key) return { mismatch: true };
    const title = clean(
      data?.title || header.match(/^Title: (.+)$/m)?.[1],
      160,
    );
    const md = data
      ? String(data.content || "").slice(0, 250000)
      : raw.slice(raw.indexOf("Markdown Content:") + 17, 250000);
    const structured = [data?.ldJson]
      .flat()
      .flatMap((entry) => entry?.["@graph"] || entry || [])
      .filter((x) => host(clean(x?.url)) === key);
    const entity = structured.find((x) =>
      /^(Organization|Corporation|WebSite)$/.test(x["@type"]),
    );
    const brand = clean(
      entity?.name ||
        data?.metadata?.["og:site_name"] ||
        data?.metadata?.["application-name"],
      75,
    );
    if (
      !title ||
      blocked(title) ||
      /Warning: Target URL returned error|Warning: This page may be showing a CAPTCHA/i.test(
        header,
      )
    )
      return;
    const parts = title.split(/\s+[|–—-]\s+|:\s+/).filter((x) => x.length < 65);
    const stub = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
    const name =
      brand ||
      parts.find(
        (x) =>
          stub(x).length >= 2 &&
          (stub(key.split(".")[0]).includes(stub(x)) || stub(key) === stub(x)),
      ) ||
      "";
    const lines = md
      .replace(/!\[[^\]\n]{0,200}\]\([^)\n]*\)/g, "")
      .replace(/\[([^\]\n]*)\]\([^)\n]*\)/g, "$1")
      .split("\n")
      .map((l) => clean(l.replace(/^[#*> -]+|[_*]/g, ""), 400))
      .filter(
        (l) =>
          l.length > 40 &&
          !/https?:|cookie|sign in|privacy policy|all rights reserved|@[a-z]|^skip to|^navigation|file edit view|^safari |^chrome /i.test(
            l,
          ),
      );
    const description = clean(
      data?.description ||
        data?.metadata?.["og:description"] ||
        entity?.description ||
        lines.find(
          (l) =>
            l.length > 70 &&
            /\b(platform|software|service|helps|teams|businesses|designed|automates|customers|solution|developers|provides|tools)\b/i.test(
              l,
            ),
        ),
    );
    const funding = clean(
      lines.find(
        (l) =>
          /\b(?:raises?|raised|funding round|series [a-h]\b)/i.test(l) &&
          /\$\s?\d/.test(l),
      ),
    );
    const links = [...md.matchAll(/\]\((https:\/\/[^\s)]+)/g)]
      .map((m) => safe(m[1]))
      .filter(Boolean);
    const careers = links.find(
      (s) =>
        host(s) === key &&
        /^\/(?:[a-z]{2}\/)?(?:jobs|careers)\/?$/i.test(new URL(s).pathname),
    );
    const org = links
      .map((l) => l.match(/^https:\/\/github\.com\/([\w-]+)\/?$/i)?.[1])
      .find(Boolean);
    return {
      title,
      name,
      description,
      url,
      context: lines.slice(0, 3).join(" "),
      funding,
      org,
      board: links.map(boardUrl).find(Boolean),
      careers: careers?.split(/[?#]/)[0],
    };
  }
  function attach(row, live) {
    if (row.key !== live.domain) throw Error("Live domain mismatch");
    const r = { ...row, reasons: [...row.reasons], live };
    if (r.nameSource === "Domain" && live.company) {
      r.company = live.company;
      r.nameSource = "Live research";
    }
    if (
      (!r.category || ["Website inference", "Wikidata"].includes(r.source)) &&
      live.category
    ) {
      r.category = live.category;
      r.source = live.categorySource;
    }
    if (!r.account)
      r.reasons = r.reasons.map((x) =>
        x.startsWith("Outside the Signals")
          ? "Outside the scored watchlist. Check identity and CRM ownership before handoff."
          : x,
      );
    if (live.mismatch) {
      r.reasons.push("Confirm the redirected domain.");
      r.route = "Hold";
    }
    return r;
  }
  async function run(
    rows,
    {
      signal,
      progress = () => {},
      research = create().research,
      people,
      onPeople = () => {},
    } = {},
  ) {
    const output = [];
    for (const r of rows) {
      signal?.throwIfAborted();
      progress(output.length, r.key);
      let live;
      try {
        live = await research(r.key, { signal, feed: r.account?.feed });
      } catch (error) {
        signal?.throwIfAborted();
        live = {
          domain: r.key,
          sources: [],
          notes: ["Research unavailable. Check the public domain."],
          coverage: 0,
          observed: new Date().toISOString(),
        };
      }
      const row = attach(r, live);
      if (people) {
        onPeople(row.key);
        row.live.people = await people(row, { signal, load: request, host });
      }
      output.push(row);
      progress(output.length, r.key, row);
    }
    return output;
  }
  return { ...create(), create, host, boardUrl, parsePage, jobs, attach, run };
})();
if (typeof module !== "undefined") module.exports = Live;
