#!/usr/bin/env node
"use strict";
const fs = require("node:fs"),
  path = require("node:path");
const { parseArgs } = require("node:util");
const E = require("./docs/enrich-core");
const People = require("./docs/people");
const { csv, auditCsv, csvCell, owner } = require("./docs/export");

// Accept JSON and the exact assignment wrappers from the static viewer.
// Treat user files as data. Never evaluate a private snapshot as JavaScript.
function readSnapshot(file, name) {
  const text = fs.readFileSync(file, "utf8").trim();
  const prefix = "window." + name + " = ";
  return JSON.parse(
    text.startsWith(prefix)
      ? text.slice(prefix.length).replace(/;$/, "")
      : text,
  );
}
async function main() {
  const { values } = parseArgs({
    options: {
      signals: {
        type: "string",
        default: path.join(__dirname, "docs/data.js"),
      },
      research: {
        type: "string",
        default: path.join(__dirname, "docs/research.js"),
      },
      input: { type: "string" },
      live: { type: "boolean" },
      "hunter-free": { type: "boolean" },
      "max-requests": { type: "string", default: "3" },
      domain: { type: "string" },
      find: { type: "string" },
      format: { type: "string", default: "audit" },
      segment: { type: "string" },
      help: { type: "boolean" },
    },
  });
  if (values.help) {
    console.log(
      "node enrich.js [--domain example.com | --find name | --input companies.csv [--live]] [--signals data.js] [--research catalog.json] [--segment Software] [--format audit|clay|hubspot|people|verified] [--hunter-free --max-requests 3]",
    );
    return;
  }
  if (
    !["audit", "clay", "hubspot", "people", "verified"].includes(values.format)
  )
    throw Error("Use audit, clay, hubspot, people or verified.");
  const snapshot = readSnapshot(values.signals, "SIGNALS");
  const refs = readSnapshot(values.research, "RESEARCH");
  const Live = require("./docs/live");
  if (values.find !== undefined) {
    const options = await Live.lookup(values.find, snapshot.accounts);
    console.log(JSON.stringify(options, null, 2));
    return;
  }
  if (
    values.domain !== undefined &&
    (values.input !== undefined || !Live.host(values.domain))
  )
    throw Error("Use one public domain or an input CSV.");
  const input = values.domain
    ? [{ domain: values.domain }]
    : values.input === undefined
      ? undefined
      : E.parse(fs.readFileSync(values.input, "utf8"));
  let rows = E.rank(E.build(snapshot.accounts, refs, input), values.segment);
  const personOutput = ["people", "verified"].includes(values.format);
  if (
    values["hunter-free"] &&
    (!personOutput || (!values.domain && !values.input))
  )
    throw Error("Use --domain or --input with --format people or verified.");
  if (values.format === "verified" && !values["hunter-free"])
    throw Error(
      "Verified export requires --hunter-free and a local free account.",
    );
  const verify = values["hunter-free"]
    ? await require("./hunter").connect(process.env.HUNTER_API_KEY, {
        limit: Number(values["max-requests"]),
      })
    : null;
  if (values.live || values.domain || personOutput) {
    rows = await Live.run(rows, {
      people: (r, ctx) =>
        People.discover(r, {
          ...ctx,
          target: r.account ? owner(r.account) : "Marketing leadership",
        }),
      progress: (n, d, r) => {
        if (r)
          console.error(
            n +
              "/" +
              rows.length +
              " · " +
              d +
              " · " +
              r.live.sources.length +
              " sources",
          );
      },
    });
  }
  if (personOutput) {
    if (verify) for (const row of rows) await verify(row);
    const file = People.toCsv(rows, csvCell, values.format === "verified");
    console.error(
      file.split("\r\n").length - 1,
      "people rows ·",
      rows
        .flatMap((r) => r.live.people.contacts)
        .filter((c) => c.status === "Verified").length,
      "verified",
    );
    process.stdout.write(file + "\r\n");
    return;
  }
  const date = snapshot.observed.slice(0, 10);
  const selected = rows.map((r) => r.account).filter(Boolean);
  const output =
    values.format === "audit"
      ? auditCsv(rows, date)
      : csv(selected, values.format, date, rows);
  const n = E.handoff(selected, rows).length;
  console.error(
    `${rows.length} domains · ${n} for review · ${rows.length - n} on hold`,
  );
  process.stdout.write(output + "\r\n");
}
main().catch((error) => {
  console.error("Enrich failed · " + error.message);
  process.exitCode = 1;
});
