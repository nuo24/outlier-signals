"use strict";
// Adapted workflow from Graphed's enrichment-tables and enrich-linkedin-engagers.
// Keep role evidence, publication and mailbox verification independent.
const People = (() => {
  const guides = {
    "tryprofound.com": [
      "/newsroom/two-years-partnering-with-profound-to-win-in-ai-search",
      "/newsroom/profound-raises-usd180m-series-d-at-usd1-8b-valuation-to-build-the-ai-platform-for-marketing-teams",
    ],
    "hubspot.com": ["/company/management"],
  };
  const validName = (s) =>
    typeof s === "string" &&
    s.length <= 70 &&
    /^\p{Lu}[\p{L}.'’-]+(?: (?:\p{Lu}[\p{L}.'’-]+|de|van|von|da)){1,4}$/u.test(
      s,
    ) &&
    !/\b(About|Leadership|Team|Board|People|Management|Executive|President|Contact|Careers|Chief|Officer|Founder|Meet|Our|Sales|Marketing|Read|More|Blog|News|Growth|Director|Investor|Company|View|Advisors|Members|Login|Sign|The|Vice|Privacy|Support|Learn)\b/i.test(
      s,
    );
  const clean = (s) =>
    typeof s === "string" ? s.replace(/\s+/g, " ").trim() : "";
  function fit(title, target = "") {
    const t = clean(title);
    if (
      t.length > 105 ||
      !/^(?:(?:senior|executive|global|group|sr\.?) )?(?:co[- ]?founder|founder|ceo|cmo|cro|chief |vice president|head of|director|vp\b|svp\b|evp\b|president\b|managing director|(?:marketing|growth|seo|demand generation|digital|content|organic search|brand|product marketing|web|gtm|revenue operations|performance marketing) (?:director|lead|manager|head))\b/i.test(
        t,
      ) ||
      /\b(former|past|retired|emeritus|ex-|assistant|intern|vacancy|advisor|hiring|apply|joined|years|previously|partner at|of the|our|at)\b|[<>@!?]/i.test(
        t,
      )
    )
      return;
    const specialist =
      /\b(SEO|GEO|AEO|search|organic|content|growth|digital|demand gen(?:eration)?|product marketing|web|brand|GTM|marketing operations|revenue operations|RevOps|go.to.market)\b/i;
    if (specialist.test(t)) {
      const match = t
        .toLowerCase()
        .split(/\W+/)
        .filter(
          (w) =>
            w.length > 2 &&
            !["marketing", "lead", "director", "head", "chief"].includes(w),
        )
        .some((w) => target.toLowerCase().split(/\W+/).includes(w));
      return {
        score: match ? 100 : 85,
        why: match
          ? "Matches the owner suggested by Signals"
          : "Relevant growth or GTM function",
      };
    }
    if (/\b(marketing|cmo)\b/i.test(t))
      return { score: 90, why: "Marketing leadership" };
    if (/\b(revenue|sales|cro)\b/i.test(t))
      return { score: 62, why: "Commercial leadership" };
    if (/\b(CEO|chief executive officer|founder|cofounder)\b/i.test(t))
      return {
        score: 40,
        why: "Executive fallback · check functional ownership",
      };
  }
  const norm = (s) =>
    s
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^a-z]/g, "");
  function emailFor(email, domain, name) {
    const [local, d, ...extra] = String(email || "")
      .toLowerCase()
      .split("@");
    if (
      extra.length ||
      d !== domain ||
      !/^[a-z0-9][a-z0-9._-]{0,62}$/.test(local) ||
      /^(info|sales|marketing|admin|help|press|support|jobs|contact|team|hello|billing|media|office|partners|ceo|founders?|careers|privacy|news|legal|recruiting|growth|pr|business|investors?)$/.test(
        local,
      )
    )
      return "";
    const words = name.split(" "),
      a = norm(words[0]),
      b = norm(words.at(-1));
    if (!a || !b) return "";
    return [
      a,
      b,
      a + b,
      a[0] + b,
      a + b[0],
      b + a,
      b + a[0],
      norm(name),
    ].includes(norm(local))
      ? local + "@" + d
      : "";
  }
  function candidate(name, title, url, target, kind, email = "") {
    name = clean(name);
    title = clean(title);
    const f = fit(title, target);
    if (!validName(name) || !f) return;
    return {
      name,
      title,
      url,
      kind,
      ...f,
      email,
      status: email ? "Published · unverified" : "No verified email",
    };
  }
  function rank(list) {
    const byName = new Map();
    for (const p of list.filter(Boolean).sort((a, b) => b.score - a.score)) {
      const key = p.name.toLowerCase(),
        old = byName.get(key);
      if (!old) byName.set(key, p);
      else if (!old.email && p.email)
        byName.set(key, {
          ...old,
          email: p.email,
          emailSource: p.url,
          status: p.status,
        });
    }
    return [...byName.values()].slice(0, 5);
  }
  function extract(raw, key, brand, target, host) {
    const d = raw?.data;
    if (!d || d.httpStatus >= 400) return [];
    const url = d.finalUrl || d.url;
    if (!/^https:\/\//.test(url) || host(url) !== key) return [];
    const out = [],
      add = (n, t, kind, e) => {
        const p = candidate(n, t, url, target, kind);
        if (!p) return;
        const mail = emailFor(e, key, p.name);
        if (mail) {
          p.email = mail;
          p.status = "Published · unverified";
          p.emailSource = url;
        }
        out.push(p);
      };
    const orgs = [d.ldJson].flat().flatMap((x) => x?.["@graph"] || x || []);
    for (const org of orgs) {
      if (
        !["Organization", "Corporation"].includes(org["@type"]) ||
        host(org.url) !== key
      )
        continue;
      for (const person of [org.employee, org.employees, org.founder]
        .flat()
        .filter((v) => v?.["@type"] === "Person")) {
        add(
          person.name,
          person.jobTitle,
          "Organization data",
          typeof person.email === "string"
            ? person.email.replace(/^mailto:/i, "")
            : "",
        );
      }
    }
    const md = String(d.content || "").slice(0, 180000);
    const lines = md
      .split(/\r?\n/)
      .filter((l) => !/^\s*[-*]\s+\[/.test(l))
      .map((l) =>
        clean(
          l
            .replace(/!\[[^\]\n]{0,200}\]\([^)]+\)/g, "")
            .replace(/\[([^\]]{1,160})\]\([^)]+\)/g, "$1")
            .replace(/^[#>* -]+/, "")
            .replace(/\*\*/g, ""),
        ),
      )
      .filter(Boolean);
    const leadership =
      /\/(?:about(?:-us)?|our-team|company|management|team|executives?|leaders(?:hip)?|our-people|management-team)(?:\/|$)/i.test(
        new URL(url).pathname,
      );
    let excluded = false;
    for (let i = 0; i < lines.length; i++) {
      const s = lines[i];
      if (s.length > 1800) continue;
      if (
        /^(?:our )?(?:investors|board of directors|advisors|testimonials|customers|partners|backers|client stories|alumni)\b/i.test(
          s,
        )
      )
        excluded = true;
      if (
        /^(?:our )?(?:executive team|leaders|leadership|management team|founders|management|company leadership)$/i.test(
          s,
        )
      )
        excluded = false;
      if (leadership && !excluded) {
        const parts = s.split(
          /\s+[|–—-]\s+|,\s+(?=(?:Chief |Head of |CEO|CMO|VP |Co-Founder|Director))/,
        );
        const name = parts.length === 2 ? parts[0] : s;
        const title = parts.length === 2 ? parts[1] : lines[i + 1];
        if (
          validName(name) &&
          title &&
          !/\b(?:of|at) [A-Z][a-z]+ (?:Inc|Ltd|LLC)\b/.test(title)
        ) {
          const address = lines[i + (parts.length === 2 ? 1 : 2)] || "";
          add(name, title, "Company team page", address);
        }
      }
      // Require explicit employer attribution on news pages. Exclude customers and quotes by partners.
      for (const m of s.matchAll(
        /(?:said |says |^|[“”"] )(\p{Lu}[\p{L}’'-]+(?: \p{Lu}[\p{L}’'-]+){1,3})(?:, | \()([^()]{2,65}) (?:of|at) ([\p{L}\d.-]+(?: [\p{L}\d-]+){0,3})/gu,
      )) {
        if (norm(brand) && norm(m[3].replace(/\.$/, "")) === norm(brand))
          add(m[1], m[2], "Company announcement");
      }
    }
    return rank(out);
  }
  function links(data, key, host) {
    const found = [];
    for (const match of String(data?.content || "")
      .slice(0, 220000)
      .matchAll(/\]\((https:\/\/[^)\s]+)/g)) {
      try {
        const u = new URL(match[1]);
        if (
          host(u.hostname) === key &&
          !u.username &&
          !u.password &&
          !u.port &&
          /^\/(?:[a-z]{2}\/)?(?:(?:company|about|about-us)\/)?(?:about|about-us|company|our-team|our-people|team|leadership|leaders|management|executive-team|management-team)\/?$/i.test(
            u.pathname,
          )
        )
          found.push(u.pathname);
      } catch {}
    }
    return found.sort(
      (a, b) =>
        Number(/team|lead|management/.test(b)) -
        Number(/team|lead|management/.test(a)),
    );
  }
  function suppressed(row) {
    return (
      !!(row.crm && row.crm.toLowerCase() !== "prospect") ||
      !!row.ref?.related_record ||
      row.account?.stage === "Held" ||
      row.live?.mismatch ||
      row.reasons.some((s) => /conflicting|redirect|crm status/i.test(s))
    );
  }
  async function discover(
    row,
    { signal, load, host, target = "Marketing leadership" },
  ) {
    const key = row.key,
      record = {
        target,
        contacts: [],
        checked: [],
        observed: new Date().toISOString(),
        notes: [],
      };
    if (!host(key) || suppressed(row)) {
      record.skipped = true;
      record.notes.push("Skipped for a domain, CRM or relationship check.");
      return record;
    }
    const brand =
      row.live?.company || row.account?.company || key.split(".")[0];
    const read = async (path) => {
      signal?.throwIfAborted();
      const url = "https://" + key + path;
      try {
        const raw = await load("https://r.jina.ai/" + url, signal, true);
        const d = raw?.data;
        if (!d || d.httpStatus >= 400 || host(d.finalUrl || d.url) !== key)
          return;
        record.checked.push(url);
        record.contacts.push(...extract(raw, key, brand, target, host));
        return d;
      } catch {
        signal?.throwIfAborted();
        record.notes.push("Page unavailable · " + path);
      }
    };
    const home = await read("/");
    const paths = guides[key] || [
      ...new Set([...links(home, key, host), "/about", "/team"]),
    ];
    for (let index = 0; index < Math.min(paths.length, 2); index++) {
      const path = paths[index];
      if (rank(record.contacts).some((p) => p.score >= 90) && !guides[key])
        break;
      const d = await read(path);
      if (d && !guides[key])
        paths.splice(
          index + 1,
          0,
          ...links(d, key, host).filter(
            (x) => x !== path && /team|leadership|management/.test(x),
          ),
        );
    }
    for (const person of row.live?.executives || [])
      record.contacts.push(
        candidate(
          person.name,
          person.title,
          person.url,
          target,
          "Wikidata · confirm tenure",
        ),
      );
    record.contacts = rank(record.contacts);
    return record;
  }
  function toCsv(rows, cell, verifiedOnly = false) {
    const values = [
      [
        "Domain",
        "Company",
        "Target role",
        "Name",
        "Title",
        "Why",
        "Source",
        "Role URL",
        "Email status",
        "Verified work email",
        "Published address (unverified)",
        "Email source",
        "Checked UTC",
        "CRM route",
      ],
    ];
    for (const row of rows) {
      const info = row.live?.people;
      if (!info) continue;
      for (const p of info.contacts) {
        if (
          verifiedOnly &&
          (p.status !== "Verified" || !p.email || suppressed(row))
        )
          continue;
        values.push([
          row.key,
          row.company,
          info.target,
          p.name,
          p.title,
          p.why,
          p.kind,
          p.url,
          p.status,
          p.status === "Verified" ? p.email : "",
          p.status === "Published · unverified" ? p.email : "",
          p.emailSource || "",
          p.verifiedAt || info.observed,
          row.route,
        ]);
      }
    }
    return values.map((r) => r.map(cell).join(",")).join("\r\n");
  }
  return {
    candidate,
    rank,
    emailFor,
    extract,
    links,
    discover,
    suppressed,
    toCsv,
  };
})();
if (typeof module !== "undefined") module.exports = People;
