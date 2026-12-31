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
  function hero() {
    const active = location.hash === "#enrich";
    title.textContent = active ? "OUTLIER Enrich" : original[0];
    sub.textContent = active
      ? "Match companies to hiring signals and check who owns the account."
      : original[1];
    document.title = active ? "OUTLIER Enrich · Company research" : original[3];
    const values = [
      [batch.length, "Unique domains"],
      [batch.filter((r) => r.source === "Research").length, "Categories added"],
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
    <div class="ask section ${r.reasons.length ? "warning" : ""}">
    <div class="eyebrow">${r.reasons.length ? "Hold from export" : "Next check"}</div>
    ${r.reasons.map((x) => `<p>${esc(x)}</p>`).join("") || "<p>Verify the live role and check for an existing account owner in your CRM before import.</p>"}
    ${ref?.relationship_source ? link(ref.relationship_source, "Check relationship") : ""}
    </div>
    <div class="section"><div class="eyebrow">Product category · ${r.source === "Input" ? "kept from CSV" : r.source === "Research" ? "added" : "unknown"}</div>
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
  function draw() {
    const q = $("lookup").value.trim().toLowerCase();
    const pool = batch.filter((r) =>
      [
        r.key,
        r.company,
        r.category,
        r.ref?.related_record,
        r.account?.company,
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
    <span class="brand">${r.account ? symbol(r.account) : '<span class="symbol" style="--tone:#718179">?</span>'}<span><strong>${esc(r.company)}</strong><small>${esc(r.key)}</small></span></span>
    <span class="signal"><strong title="${esc(r.category)}">${esc(r.category || "No category")}</strong><small>${r.account ? esc(r.account.segment) + " · " + r.account.score + "/100" : "Unmatched"}${fit && fit === r.account?.segment ? " · Fit" : ""}</small></span>
    ${badge(r)}</button>`,
        )
        .join("") ||
      '<div class="blank">No matches. <button id="clearList">Clear filters</button></div>';
    const n = view.filter((r) => r.route === "Review").length;
    $("queueSize").textContent =
      view.length + " records · " + n + " for review";
    $("reviewExport").disabled = !n;
    $("audit").disabled = !view.length;
    $("audit").title = "Download all filtered decisions, including holds";
    $("queue").scrollTop = 0;
    record();
  }
  function refresh(key) {
    const n = batch.reduce((s, r) => s + r.count, 0);
    $("batchInfo").textContent =
      batch === defaultBatch
        ? "Signals · " + stamp
        : n + " rows · " + (n - batch.length) + " merged";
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
    $("loadBox").close();
    refresh();
    render();
  };
  $("restore").onclick = () => {
    batch = defaultBatch;
    refresh();
    render();
  };
  document.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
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
  window.addEventListener("hashchange", hero);
  refresh();
})();
