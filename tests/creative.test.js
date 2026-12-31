const { test } = require("node:test"),
  assert = require("node:assert/strict"),
  fs = require("node:fs"),
  path = require("node:path"),
  os = require("node:os");
const { choices, base, prompts, draw } = require("../docs/creative/engine.js");
const { prepare, approval, commit, api } = require("../linkedin.cjs");
const future = "2099-04-06T13:00:00Z";
const text = {
  lane: "marketing-engineering",
  type: "text",
  text: "Test draft",
  dueAt: future,
};
function sample(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "outlier-test-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, "queue.json");
  return {
    dir,
    read: (rows, channel = "target") => {
      fs.writeFileSync(file, JSON.stringify(rows));
      return prepare(file, channel);
    },
  };
}
test("3 creative treatments and a separate fixed film prompt", () => {
  assert.equal(choices.length, 3);
  const p = prompts({ ...base, brand: "Example brand" });
  assert.match(p.selfie, /Example brand/);
  assert.match(p.video, /No reviews/);
  assert.match(p.rooftop, /N8 Finds/);
  assert.doesNotMatch(p.rooftop, /Example brand/);
});
test("Export dimensions, vertical safe zones and brand close", () => {
  let lines = [];
  const ctx = new Proxy(
    {
      fillText: (s, x, y) => lines.push([s, y]),
      createLinearGradient: () => ({ addColorStop() {} }),
    },
    { get: (obj, k) => obj[k] ?? (() => {}) },
  );
  const canvas = { getContext: () => ctx },
    img = { width: 1122, height: 1402 };
  draw(canvas, img, base);
  assert.equal(canvas.height, 1350);
  draw(canvas, img, base, true);
  assert.equal(canvas.height, 1920);
  assert.ok(lines.every((l) => l[1] < 1498));
  lines = [];
  draw(canvas, img, base, true, 6);
  assert.ok(lines.some((l) => l[0] === base.cta && l[1] === 1254));
});
test("Preview code binds destination, media, schedule and text", (t) => {
  const { read, dir } = sample(t),
    a = approval(read([text]));
  for (const b of [
    read([text], "another"),
    read([{ ...text, text: "Edit" }]),
    read([{ ...text, dueAt: "2099-04-07T10:00:00Z" }]),
  ])
    assert.notEqual(a, approval(b));
  const photo = { ...text, type: "image", file: "img.jpg" };
  const f = path.join(dir, photo.file);
  fs.writeFileSync(f, Buffer.from("ffd8ff" + "00".repeat(20), "hex"));
  const before = approval(read([photo]));
  fs.appendFileSync(f, "edit");
  assert.notEqual(before, approval(read([photo])));
});
test("Rejects path traversal, wrong types, duplicate drafts and unsafe dates", (t) => {
  const { read, dir } = sample(t);
  fs.writeFileSync(path.join(dir, "img.png"), "invalid media file");
  for (const draft of [
    { dueAt: "2000-01-01T01:00:00Z" },
    { dueAt: "2099-01-01T00:00" },
    { type: "image", file: "../img.png" },
    { type: "image", file: "img.png" },
    { type: "text", file: "extra" },
    { type: "post" },
  ])
    assert.throws(() => read([{ ...text, ...draft }]));
  assert.throws(() => read([text, text]));
});
test("Scheduled and unresolved submissions are not resent", async (t) => {
  const { read, dir } = sample(t);
  let calls = 0;
  const client = {
    schedule: async () => {
      calls++;
      if (calls > 1) throw Error("timeout");
      return "receipt";
    },
  };
  const send = (rows) => commit(rows, client, {}, dir);
  await send(read([text]));
  await send(read([text]));
  assert.equal(calls, 1);
  const changed = read([{ ...text, text: "test 2" }]);
  await assert.rejects(send(changed), /timeout/);
  await assert.rejects(send(changed), /unresolved/);
  assert.equal(calls, 2);
});
test("Buffer uploads exact media bytes before a LinkedIn-only scheduled mutation", async () => {
  const dest = { service: "linkedin", id: "target", org: "w" };
  const bytes = Buffer.from("media");
  let uploads = 0;
  const client = api("test", async (url, req) => {
    assert.equal(req.redirect, "error");
    if (url.startsWith("https://uploads.buffer.com/")) {
      assert.deepEqual(req.body, bytes);
      uploads++;
      return Response.json({ id: "asset", type: "video", status: "ready" });
    }
    const {
      variables: { input },
    } = JSON.parse(req.body);
    assert.equal(input.mode, "customScheduled");
    assert.equal(input.channelId, dest.id);
    assert.deepEqual(input.assets, [{ video: { id: "asset" } }]);
    return Response.json({
      data: { createPost: { post: { id: "scheduled" } } },
    });
  });
  const row = {
    preview: { ...text, channel: "target", type: "video", file: "film.mp4" },
    bytes,
  };
  await assert.rejects(client.schedule(row, { ...dest, service: "facebook" }));
  assert.equal(uploads, 0);
  assert.equal(await client.schedule(row, dest), "scheduled");
  assert.equal(uploads, 1);
});

test("Creative cannot export LinkedIn posts or feed the professional queue", (t) => {
  const { read } = sample(t);
  for (const draft of [
    { lane: undefined },
    { lane: "ads" },
    { text: "N8 Finds sale" },
    { text: "Nate Finds" },
    { text: "N8.finds" },
    { type: "image", file: "ad-1.png" },
    { type: "video", file: "dress-code.mp4" },
  ])
    assert.throws(() => read([{ ...text, ...draft }]), /professional/i);
  assert.equal(require("../docs/creative/engine").posts, undefined);
  for (const f of ["docs/creative/studio.js", "docs/index.html", "render.cjs"])
    assert.doesNotMatch(
      fs.readFileSync(path.join(__dirname, "..", f), "utf8"),
      /crQueue|crPost|linkedin[.]json|data-mode="social"/,
    );
});
