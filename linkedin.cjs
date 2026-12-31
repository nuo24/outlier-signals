// Private local Buffer bridge for LinkedIn. No API calls in preview mode.
const fs = require("node:fs"),
  path = require("node:path"),
  { createHash } = require("node:crypto");
const { parseArgs } = require("node:util");
const sha = (s) => createHash("sha256").update(s).digest("hex");
// Known demo media are ineligible even if copied under a different filename.
const excludedAssets = new Set([
  "00a1a6baea626b78c0b49e25c6949ba01d49d5b5a057782f1397ddc1da1e2708",
  "1ebc01395b8d260c72fd46e741d662952d4ded7f96c8839035a24c88d08e7975",
  "2330610a5e5db9d66accdc1a0b737dd8e54fe53736d4026ffae1b51cd9bbb9a4",
  "3d78370e425c9698e4041bd07b05b40b0a773831eaff2db3b48fbef11ac94439",
  "3ece98a373d79f4ec32a7c58acfc502529bec84a6a935f954c99782f755bd567",
  "500d848e488a7bf453e9907b75024538949eac91854d21c8e15a1bb116a73a8d",
  "87d68ccd4d5713e1574ffe21c5b1894e1a7c32926c04f38f814831675bbb9d1e",
  "8cf937ed6084783a14cc41e450cdc538e2eddc9ca5c5eb42fda2f693939e23cb",
  "a92b01f1f573fc0362f12b5e604eb97a08a3b8ce989983ee202a8fe3be67ffef",
  "b312480e2e7444911d01b03254b549e3ad362cc113240584f4fed6e8093a39e8",
  "cebd7a422dcd4a358b540af77c09ff3e843457a298640c0839a8b6aaafcd4070",
  "de2e5b94f9ad5c761ecc6db4cb8b0cf565733ced0dd66ba79bcb8bfaf221bc55",
  "ef9a170d5c7aa85a3bfcac192bd7261045cb955bd72154140f1bc2369db6f8ca",
]);
function prepare(file, channel, now = Date.now()) {
  const drafts = JSON.parse(fs.readFileSync(file, "utf8"));
  if (!Array.isArray(drafts) || !drafts.length || drafts.length > 10)
    throw Error("Choose 1 to 10 drafts.");
  const times = new Set(),
    seen = new Set();
  return drafts.map(({ lane, text, type, dueAt, file: name }, i) => {
    const fail = (message) => {
      throw Error("Draft " + (i + 1) + " · " + message);
    };
    const blocked =
      /(?:n8|nate|neat)[\W_]*finds|dress-code\.mp4|rooftop-take|find-your-fit|outlier-signals\/creative\/|#creative\b/i;
    if (
      lane !== "marketing-engineering" ||
      blocked.test(text) ||
      blocked.test(name) ||
      blocked.test(file) ||
      /^(ad-\d+b?|story|motion|vote|rooftop|poster)\./i.test(name)
    )
      fail("Only professional marketing engineering drafts are allowed.");
    if (
      typeof text !== "string" ||
      !text.trim() ||
      text.length > 3000 ||
      !["text", "image", "video"].includes(type)
    )
      fail("Invalid text or post type.");
    if (
      !/T.+(Z|[+-]\d\d:\d\d)$/.test(dueAt) ||
      !(Date.parse(dueAt) > now + 60000)
    )
      fail("Choose an ISO time with zone at least a minute ahead.");
    const due = new Date(dueAt).toISOString();
    if (times.has(due) || seen.has(text.trim()))
      fail("Duplicate copy or time.");
    times.add(due);
    seen.add(text.trim());
    let bytes;
    if (type !== "text") {
      if (
        typeof name !== "string" ||
        !/^[a-zA-Z0-9][a-zA-Z0-9_. -]*$/.test(name) ||
        !(
          type === "image" ? /\.(jpg|png|jpeg|webp)$/i : /\.(mp4|mov|webm)$/i
        ).test(name)
      )
        fail("Attach a matching local media filename next to the JSON.");
      const src = path.join(path.dirname(file), name),
        stat = fs.lstatSync(src);
      if (
        !stat.isFile() ||
        stat.size < 12 ||
        stat.size > (type === "image" ? 40 : 100) * 1024 * 1024
      )
        fail("Invalid or oversized attachment.");
      bytes = fs.readFileSync(src);
      if (excludedAssets.has(sha(bytes)))
        fail("Creative assets are excluded from professional posts.");
      const header = bytes.subarray(0, 12).toString("hex");
      const matches = /\.png$/i.test(name)
        ? header.startsWith("89504e470d0a1a0a")
        : /\.jpe?g$/i.test(name)
          ? header.startsWith("ffd8ff")
          : /\.webp$/i.test(name)
            ? header.startsWith("52494646") && header.endsWith("57454250")
            : /\.webm$/i.test(name)
              ? header.startsWith("1a45dfa3")
              : header.slice(8, 16) === "66747970";
      if (!matches) fail("Attachment signature does not match its extension.");
    } else if (name) fail("Text draft has unexpected file.");
    const preview = {
      channel,
      type,
      text,
      dueAt: due,
      file: name || null,
      media: bytes ? sha(bytes) : null,
    };
    return { preview, bytes, id: sha(JSON.stringify(preview)) };
  });
}
function api(token, send = fetch) {
  if (!token)
    throw Error(
      "Set BUFFER_API_KEY locally or use the outlier-buffer Keychain entry.",
    );
  async function request(url, headers, body) {
    const res = await send(url, {
      headers: { ...headers, Authorization: "Bearer " + token },
      method: "POST",
      body,
      redirect: "error",
      signal: AbortSignal.timeout(90000),
    });
    if (!res.ok) throw Error("Buffer HTTP " + res.status);
    return res.json();
  }
  async function gql(query, variables = {}) {
    const response = await request(
      "https://api.buffer.com",
      { "Content-Type": "application/json" },
      JSON.stringify({ query, variables }),
    );
    if (response.errors?.length || !response.data)
      throw Error(
        "Buffer query failed. Check scopes, channel and Buffer dashboard.",
      );
    return response.data;
  }
  return {
    async channels() {
      const list = [];
      for (const org of (
        await gql("query { account { organizations { id name } } }")
      ).account.organizations) {
        const { channels } = await gql(
          "query Channels($org: OrganizationId!) { channels(input: { organizationId: $org }) { name id service } }",
          { org: org.id },
        );
        for (const c of channels)
          if (c.service.toLowerCase() === "linkedin")
            list.push({ ...c, org: org.id, workspace: org.name });
      }
      return list;
    },
    async schedule(row, dest) {
      const { type, file, text, dueAt, channel } = row.preview;
      if (
        channel !== dest.id ||
        dest.service.toLowerCase() !== "linkedin" ||
        !(Date.parse(dueAt) > Date.now())
      )
        throw Error("Incorrect account or past date.");
      const assets = [];
      if (row.bytes) {
        const b64 = (s) => Buffer.from(s).toString("base64");
        const asset = await request(
          "https://uploads.buffer.com/uploads",
          {
            "Content-Type": "application/offset+octet-stream",
            "Tus-Resumable": "1.0.0",
            "Upload-Length": String(row.bytes.length),
            "Upload-Metadata":
              "filename " + b64(file) + ",organizationId " + b64(dest.org),
          },
          row.bytes,
        );
        if (asset.status !== "ready" || !asset.id || asset.type !== type)
          throw Error("Asset was not ready.");
        assets.push({ [type]: { id: asset.id } });
      }
      const input = {
        text,
        channelId: channel,
        schedulingType: "automatic",
        mode: "customScheduled",
        dueAt,
        assets,
      };
      const result = await gql(
        "mutation Schedule($input: CreatePostInput!) { createPost(input: $input) { ... on PostActionSuccess { post { id } } ... on MutationError { message } } }",
        { input },
      );
      const id = result.createPost?.post?.id;
      if (!id)
        throw Error("No scheduling receipt. Check your Buffer dashboard.");
      return id;
    },
  };
}
function key() {
  if (process.env.BUFFER_API_KEY) return process.env.BUFFER_API_KEY;
  if (process.platform === "darwin")
    try {
      return require("node:child_process")
        .execFileSync(
          "/usr/bin/security",
          [
            "find-generic-password",
            "-s",
            "outlier-buffer",
            "-a",
            process.env.USER,
            "-w",
          ],
          { stdio: ["ignore", "pipe", "ignore"] },
        )
        .toString()
        .trim();
    } catch {}
}
const approval = (rows) =>
  sha(JSON.stringify(rows.map((row) => row.id))).slice(0, 16);
async function commit(rows, client, dest, dir) {
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  for (const row of rows) {
    const receipt = path.join(dir, row.id + ".json");
    if (fs.existsSync(receipt)) {
      if (JSON.parse(fs.readFileSync(receipt)).postId) {
        console.log("Already scheduled", row.id.slice(0, 8));
        continue;
      }
      throw Error(
        "Earlier attempt unresolved. Check Buffer before reconciling " +
          receipt,
      );
    }
    fs.writeFileSync(receipt, JSON.stringify({ state: "pending" }), {
      flag: "wx",
      mode: 0o600,
    });
    const postId = await client.schedule(row, dest);
    fs.writeFileSync(
      receipt,
      JSON.stringify({ state: "scheduled", postId, dueAt: row.preview.dueAt }),
    );
    console.log("Scheduled", postId, row.preview.dueAt);
  }
}
async function main() {
  const {
    values: v,
    positionals: [file],
  } = parseArgs({
    allowPositionals: true,
    options: {
      channel: { type: "string" },
      channels: { type: "boolean" },
      schedule: { type: "string" },
    },
  });
  if (v.channels) return console.table(await api(key()).channels());
  if (!file || !v.channel)
    throw Error("Use --channels or supply a draft JSON and --channel ID.");
  const rows = prepare(file, v.channel),
    code = approval(rows);
  if (v.schedule === undefined) {
    console.log(
      JSON.stringify(
        rows.map((r) => r.preview),
        null,
        2,
      ),
    );
    console.log(
      "Preview only. Check every draft and account before using --schedule " +
        code,
    );
    return;
  }
  if (code !== v.schedule)
    throw Error("Drafts changed or approval code incorrect. Preview again.");
  const client = api(key()),
    dest = (await client.channels()).find((c) => c.id === v.channel);
  if (!dest) throw Error("Select a connected LinkedIn channel.");
  await commit(rows, client, dest, path.join(__dirname, "private", "receipts"));
}
if (require.main === module)
  main().catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  });
module.exports = { api, prepare, approval, commit };
