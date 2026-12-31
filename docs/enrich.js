"use strict";
(() => {
  const title = document.querySelector(".hero h1"),
    sub = document.querySelector(".hero p");
  const original = [
    title.textContent,
    sub.textContent,
    $("stats").innerHTML,
    document.title,
  ];
  let route = "All",
    current,
    view = [];
  let controller;
  function report(text) {
    $("researchStatus").textContent = text;
  }
  function busy(active) {
    for (const id of [
      "goLive",
      "exportPeople",
      "importList",
      "restore",
      "researchBatch",
      "audit",
      "save",
      "reviewExport",
      "companyQuery",
    ])
      $(id).disabled = active;
    $("stopLive").hidden = !active;
    $("researchBar").setAttribute("aria-busy", String(active));
    $("candidates").replaceChildren();
  }

  const peopleMode = () => location.hash === "#people";
  const targetFor = (r) =>
    r.account ? owner(r.account) : "Marketing leadership";
  function peopleDetails(r) {
    const info = r.live?.people;
    const target = info?.target || targetFor(r);
    if (!info)
      return `<section class="personBox"><div class="eyebrow">Target role</div><strong>${esc(target)}</strong>
      ${People.suppressed(r) ? "<p>Resolve the account hold before looking up people.</p>" : `<button class="lookupPeople" data-people="${esc(r.key)}">Find decision-makers →</button>`}</section>`;
    return `<section class="personBox">
      <div class="line"><div class="eyebrow">OUTLIER People</div><span class="meter">${info.contacts.length} found</span></div>
      <p>Target · ${esc(target)}</p>
      ${
        info.contacts
          .map(
            (
              person,
              i,
            ) => `<div class="personRow"><span class="initials" aria-hidden="true">${esc(
              person.name
                .split(" ")
                .map((x) => x[0])
                .slice(0, 2)
                .join(""),
            )}</span>
      <div><strong>${esc(person.name)}</strong><div>${esc(person.title)}</div>
      <small>${esc(person.why)}</small>
      ${link(person.url, person.kind)}
      <div class="emailState">${esc(person.status)}${person.email ? " · " + esc(person.email) : ""}</div></div></div>`,
          )
          .join("") ||
        `<p>${esc(info.notes[0] || "No named role found in the public sources checked. Try a verified directory search locally.")}</p>`
      }
      <details><summary>Sources and email verification</summary><p>Role evidence can age. Confirm the person still holds this role. An address published online has not passed mailbox verification. The private CLI checks Hunter Free and withholds catch-all results.</p>
      ${info.checked.map((u) => link(u, new URL(u).pathname)).join("")}
      ${link("https://github.com/nuo24/outlier-signals#outlier-people", "Set up private verification")}</details></section>`;
  }
  function liveDetails(l) {
    if (!l) return "";
    const h = l.hiring;
    const facts = [
      ["Industry", l.sector],
      ["Location", l.location],
      ["Founded", l.founded],
      ["Employees", l.employees],
      ["Public repositories", l.github?.repos],
      ["Recent repo languages", l.github?.languages],
      ["Last observed push", l.github?.pushed],
    ];
    return `<section class="liveDetails">
        <div class="line"><span class="eyebrow">Web research · ${esc(l.observed.slice(0, 10))}</span>
        <span class="meter" title="Available fields out of eight">${l.coverage}/8 fields</span></div>
        ${l.title ? `<p><strong>${esc(l.title)}</strong></p>` : ""}
        ${l.summary ? `<p>${esc(l.summary)} <small>· ${esc(l.summarySource)}</small></p>` : ""}
        ${facts
          .filter(([, v]) => v || v === 0)
          .map(
            ([k, v]) =>
              `<div class="line fact"><span>${k}</span><strong>${esc(v)}</strong></div>`,
          )
          .join("")}
        ${h ? `<div class="jobBox"><div class="eyebrow">${esc(h.provider)} · Hiring</div><p><b>${h.count}</b> listings · <b>${h.related}</b> GTM title matches</p>${h.roles.map((j) => link(j.url, j.title)).join("")}</div>` : l.careers ? link(l.careers, "Careers page") : ""}
        ${l.funding ? `<p>Funding mention · verify context</p><blockquote>${esc(l.funding)}</blockquote>` : ""}
        ${l.sources.length ? `<div class="sourceList">${l.sources.map((s) => link(s.url, s.label)).join("")}</div>` : "<p>No matching public evidence returned. Check the domain or retry later. Missing fields remain blank.</p>"}
        ${l.notes.length ? `<details><summary>Source notes (${l.notes.length})</summary><p>${esc(l.notes.join(" · "))}</p></details>` : ""}
      </section>`;
  }
  async function startResearch(key) {
    if (controller) return;
    const ctl = (controller = new AbortController());
    const signal = ctl.signal;
    busy(true);
    let completed = 0,
      found = 0;
    try {
      let targets;
      if (key) {
        const existing = batch.find((r) => r.key === key);
        const single =
          existing ||
          Enrich.build(accounts, window.RESEARCH, [{ domain: key }])[0];
        targets = [single];
        $("companyQuery").value = key;
      } else targets = [...batch];
      await Live.run(targets, {
        people: (r, ctx) =>
          People.discover(r, { ...ctx, target: targetFor(r) }),
        onPeople: (d) =>
          report("Checking leadership and marketing roles at " + d + "…"),
        signal,
        progress: (n, domain, row) => {
          if (!row) {
            report(`Researching ${domain} · ${n + 1} of ${targets.length}`);
            return;
          }
          completed++;
          if (row.live.sources.length) found++;
          if (key && batch === defaultBatch) batch = [row];
          else if (batch.some((r) => r.key === domain))
            batch = batch.map((r) => (r.key === domain ? row : r));
          else batch = [row, ...batch];
          if (key || completed === 1) refresh(domain);
          else {
            if (current?.key === domain) current = row;
            draw();
            hero();
          }
          render();
          for (const id of ["audit", "reviewExport", "save"])
            $(id).disabled = true;
        },
      });
      report(
        `${found} of ${completed} ${completed === 1 ? "domain" : "domains"} returned evidence · Export audit includes the visible results and sources.`,
      );
      if (key) focusRecord();
    } catch (error) {
      report(
        signal.aborted
          ? `Stopped after ${completed} domains. Completed records are available.`
          : "Research unavailable. Check the domain and try again.",
      );
    } finally {
      controller = null;
      busy(false);
      draw();
      render();
    }
  }
  $("researchBar").onsubmit = async (e) => {
    e.preventDefault();
    const q = $("companyQuery").value.trim(),
      key = Live.host(q);
    if (key) return startResearch(key);
    if (!q || q.includes(".") || /[@:\/?#]/.test(q))
      return report("Enter a public company name or website domain.");
    const ctl = (controller = new AbortController());
    busy(true);
    report("Finding company websites…");
    let choices = [];
    try {
      choices = await Live.lookup(q, accounts, ctl.signal);
    } catch {
    } finally {
      controller = null;
      busy(false);
      draw();
      render();
    }
    if (ctl.signal.aborted) return report("Search cancelled.");
    report(
      choices.length
        ? "Choose the official website to start research."
        : "No reliable match. Try the official website domain.",
    );
    for (const option of choices) {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = option.company + " · " + option.domain;
      b.title = "Suggested by " + option.via;
      b.onclick = () => startResearch(option.domain);
      $("candidates").append(b);
    }
  };
  $("companyQuery").oninput = () => {
    $("candidates").replaceChildren();
    report("");
  };
  $("researchBatch").onclick = () => startResearch();
  $("stopLive").onclick = () => controller?.abort();

  function hero() {
    if (location.hash === "#creative") {
      document.title = "OUTLIER Creative · Campaign studio";
      return;
    }
    const active = location.hash === "#enrich" || peopleMode();
    const isPeople = peopleMode();
    document.querySelector("#enrich .tools h2").textContent = isPeople
      ? "Decision-makers"
      : "Account research";
    $("goLive").innerHTML =
      (isPeople ? "Find people" : "Research company") + icon("arrow");
    $("researchBatch").textContent = isPeople ? "Find for all" : "Research all";
    const all = batch.flatMap((r) => r.live?.people?.contacts || []);
    title.textContent = isPeople
      ? "OUTLIER People"
      : active
        ? "OUTLIER Enrich"
        : original[0];
    sub.textContent = isPeople
      ? "Find marketing and growth leaders, see the evidence and check contact status."
      : active
        ? "Research a company’s products, hiring activity and public footprint."
        : original[1];
    document.title = isPeople
      ? "OUTLIER People · Decision-maker research"
      : active
        ? "OUTLIER Enrich · Company research"
        : original[3];
    const values = isPeople
      ? [
          [batch.length, "Companies"],
          [batch.filter((r) => r.live?.people).length, "Processed"],
          [all.length, "People found"],
          ["$0", "Data spend"],
        ]
      : [
          [batch.length, "Unique domains"],
          batch.some((r) => r.live)
            ? [
                batch.filter((r) => r.live?.sources.length).length,
                "With live sources",
              ]
            : [
                batch.filter((r) => r.source === "Research").length,
                "Categories added",
              ],
          [batch.filter((r) => r.route === "Hold").length, "On hold"],
          ["$0", "Data spend"],
        ];
    $("stats").innerHTML = active
      ? values
          .map(([n, label]) => `<div><b>${n}</b><span>${label}</span></div>`)
          .join("")
      : original[2];
  }
  function badge(r) {
    return `<span class="badge" data-state="${r.route === "Review" ? "Priority" : "Watch"}">${r.route}</span>`;
  }
  function record() {
    const r = current;
    if (!r) {
      $("record").innerHTML = "<p>No records in this view.</p>";
      return;
    }
    const a = r.account,
      ref = r.ref;
    $("record").innerHTML =
      `<div class="line"><div class="eyebrow">Company record</div>${badge(r)}</div>
    <div class="company">${a ? symbol(a) : ""}<div class="accountName"><h2>${esc(r.company)}</h2><small>${esc(r.key)}</small></div></div>
    ${peopleMode() ? peopleDetails(r) : ""}
    ${liveDetails(r.live)}
    ${!peopleMode() ? peopleDetails(r) : ""}
    <div class="ask section ${r.reasons.length ? "warning" : ""}">
    <div class="eyebrow">${r.reasons.length ? "Hold from CRM export" : "Next check"}</div>
    ${r.reasons.map((x) => `<p>${esc(x)}</p>`).join("") || "<p>Verify the live role and check for an existing account owner in your CRM before import.</p>"}
    ${ref?.relationship_source ? link(ref.relationship_source, "Check relationship") : ""}
    </div>
    <div class="section"><div class="eyebrow">Product category · ${r.source === "Input" ? "kept from CSV" : r.source === "Research" ? "added" : r.source === "Missing" ? "unknown" : esc(r.source)}</div>
    <p><strong>${esc(r.category || "No category on file")}</strong></p>
    ${r.source === "Research" ? link(ref.product_source, "Company source · " + ref.reviewed_utc) : ""}</div>
    ${
      a
        ? `<div class="section"><div class="eyebrow">Signals · ${a.stage} · ${a.score}/100</div>
    ${a.roles.length ? link(a.roles[0].url, a.roles[0].title) : link(a.feed, "Public job board")}<p>${esc(a.segment)} · ${stamp}</p></div>`
        : ""
    }
    ${a?.stage === "Priority" ? `<div class="section"><div class="eyebrow">Proposed test · ${esc(owner(a))}</div><p>“${esc(promptFor(a))}”</p></div>` : ""}
    <div class="trace">${r.count} input row${r.count === 1 ? "" : "s"} · Name from ${r.nameSource} · CRM ${esc(r.crm || "unchecked")}</div>
    <button class="copy back" id="backQueue">↑ Back to list</button>`;
  }
  function personCell(r) {
    const info = r.live?.people,
      p = info?.contacts[0];
    const label = p?.name || (info ? "No match" : targetFor(r));
    return `<span class="signal"><strong title="${esc(label)}">${esc(label)}</strong><small>${esc(p?.title || (info ? "See evidence" : "Target role"))}</small></span>`;
  }
  function draw() {
    document.querySelector("#enrich .titles span:nth-child(2)").textContent =
      peopleMode() ? "Lead / target" : "Product category";
    const q = $("lookup").value.trim().toLowerCase();
    const pool = batch.filter((r) =>
      [
        r.key,
        r.company,
        r.category,
        r.ref?.related_record,
        r.account?.company,
        r.live?.title,
        r.live?.sector,
        ...(r.live?.people?.contacts || []).map((c) => c.name + " " + c.title),
        r.live?.location,
        r.crm,
      ]
        .join(" ")
        .toLowerCase()
        .includes(q),
    );
    const subset = (x) => pool.filter((r) => x === "All" || x === r.route);
    $("routes").innerHTML = ["All", "Review", "Hold"]
      .map(
        (x) =>
          `<button data-route="${x}" aria-pressed="${route === x}">${x}<b>${subset(x).length}</b></button>`,
      )
      .join("");
    const fit = $("fit").value;
    view = Enrich.rank(subset(route), fit);
    if (!view.includes(current)) current = view[0];
    $("queue").innerHTML =
      view
        .map(
          (
            r,
            i,
          ) => `<button class="row cols" data-choice="${i}" aria-pressed="${current === r}">
    <span class="brand">${r.account ? symbol(r.account) : `<span class="symbol" style="--tone:#1a6957">${esc(r.company.charAt(0).toUpperCase())}</span>`}<span><strong>${esc(r.company)}</strong><small>${esc(r.key)}</small></span></span>
    ${
      peopleMode()
        ? personCell(r)
        : `<span class="signal"><strong title="${esc(r.category)}">${esc(r.category || "No category")}</strong><small>${r.account ? esc(r.account.segment) + " · " + r.account.score + "/100" : r.live ? r.live.sources.length + (r.live.sources.length === 1 ? " public source" : " public sources") : "Unmatched"}${fit && fit === r.account?.segment ? " · Fit" : ""}</small></span>
    `
    }${badge(r)}</button>`,
        )
        .join("") ||
      '<div class="blank">No matches. <button id="clearList">Clear filters</button></div>';
    const n = view.filter((r) => r.route === "Review").length;
    $("queueSize").textContent =
      view.length +
      (view.length === 1 ? " record · " : " records · ") +
      n +
      " for review";
    $("exportPeople").hidden = !view.some(
      (r) => r.live?.people?.contacts.length,
    );
    $("exportPeople").disabled = !!controller;
    $("reviewExport").disabled = !n;
    $("audit").disabled = !!controller || !view.length;
    if (controller) $("reviewExport").disabled = true;
    $("audit").title = "Download all filtered decisions, including holds";
    $("queue").scrollTop = 0;
    record();
  }
  function refresh(key) {
    const n = batch.reduce((s, r) => s + r.count, 0);
    $("batchInfo").textContent =
      batch === defaultBatch
        ? "Signals · " + stamp
        : n +
          (n === 1 ? " row · " : " rows · ") +
          (n - batch.length) +
          " merged";
    $("restore").hidden = $("batchNotice").hidden = batch === defaultBatch;
    $("lookup").value = "";
    $("fit").value = "";
    current = batch.find((r) => r.key === key);
    route = "All";
    draw();
    hero();
  }
  function focusRecord() {
    if (matchMedia("(max-width:900px)").matches) {
      $("record").focus({ preventScroll: true });
      $("record").scrollIntoView({ block: "start" });
    }
  }
  $("fit").add(new Option("By signal", ""));
  for (const segment of [...new Set(accounts.map((a) => a.segment))].sort())
    $("fit").add(new Option(segment + " first", segment));
  $("lookup").oninput = draw;
  $("fit").onchange = () => {
    current = null;
    draw();
  };
  $("exportPeople").onclick = () =>
    saveFile(People.toCsv(view, csvCell), "people-research");
  $("audit").onclick = () => saveFile(auditCsv(view, date), "enrich-audit");
  $("reviewExport").onclick = () =>
    openExport(view.map((r) => r.account).filter(Boolean));
  $("importList").onclick = () => {
    $("inputError").textContent = "";
    $("loadBox").showModal();
    $("inputList").focus();
  };
  $("loadBox").onclose = () => {
    $("inputList").value = "";
  };
  $("example").onclick = () => {
    $("inputList").value =
      "domain,company,product_category,crm_status\nhttps://www.reducto.ai/docs,Reducto,,prospect\nreducto.ai,,Document AI,\nbrex.com,,,\ngong.io,,,customer\ndoordash.com,,,\nklaviyo.com,,,\nunknown.example,,,";
    $("inputError").textContent = "Sample only. CRM values are fictional.";
  };
  $("matchList").onclick = () => {
    try {
      const input = Enrich.parse($("inputList").value);
      batch = Enrich.build(accounts, window.RESEARCH, input);
    } catch (e) {
      $("inputError").textContent = e.message;
      return;
    }
    report(
      "Local match complete. Choose " +
        $("researchBatch").textContent +
        " to fetch evidence for the full batch.",
    );
    $("candidates").replaceChildren();
    $("companyQuery").value = "";
    $("loadBox").close();
    refresh();
    render();
  };
  $("restore").onclick = () => {
    $("companyQuery").value = "";
    $("candidates").replaceChildren();
    report("");
    batch = defaultBatch;
    refresh();
    render();
  };
  document.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.demo && !controller) startResearch(b.dataset.demo);
    if (b.dataset.people && !controller) {
      location.hash = "people";
      startResearch(b.dataset.people);
      return;
    }
    if (b.dataset.enrich) {
      refresh(Enrich.domain(b.dataset.enrich));
      window.addEventListener(
        "hashchange",
        () => {
          const queue = $("queue");
          const item = queue.querySelector('[aria-pressed="true"]');
          if (item)
            queue.scrollTop +=
              item.getBoundingClientRect().top -
              queue.getBoundingClientRect().top;
          focusRecord();
        },
        { once: true },
      );
      location.hash = "enrich";
    }
    if (b.dataset.route) {
      route = b.dataset.route;
      current = null;
      draw();
      $("routes")
        .querySelector('[aria-pressed="true"]')
        .focus({ preventScroll: true });
    }
    if (b.dataset.choice !== undefined) {
      current = view[Number(b.dataset.choice)];
      $("queue")
        .querySelectorAll("button")
        .forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      record();
      focusRecord();
    }
    if (b.id === "clearList") refresh();
    if (b.id === "backQueue")
      $("queue").querySelector('[aria-pressed="true"]')?.focus();
  });
  window.addEventListener("hashchange", () => {
    hero();
    draw();
  });
  refresh();
})();
