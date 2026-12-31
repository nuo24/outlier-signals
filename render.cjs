// Optional offline renderer. The web editor needs no npm install.
const { createCanvas, loadImage } = require("@napi-rs/canvas");
const fs = require("node:fs"),
  path = require("node:path"),
  { spawn } = require("node:child_process"),
  { once } = require("node:events");
const {
  base,
  draw,
  choices,
  posts,
  prompts,
} = require("./docs/creative/engine");
const folder = process.argv[2] || "private/creative";
const custom = process.argv[3]
  ? JSON.parse(fs.readFileSync(process.argv[3], "utf8"))
  : null;
async function render() {
  fs.mkdirSync(folder, { recursive: true });
  const save = (name, data) =>
    fs.writeFileSync(path.join(folder, name), data, { flag: "wx" });
  const input = process.argv[4] || "docs/creative/rooftop.jpg";
  if (!fs.statSync(input).isFile()) throw Error("Expected a local photo file");
  const img = await loadImage(fs.readFileSync(input)),
    canvas = createCanvas(1080, 1350);
  const data = custom ? { ...base, ...custom } : base;
  for (const [i, style] of (custom ? [data] : choices).entries()) {
    draw(canvas, img, { ...data, ...style });
    save("ad-" + (i + 1) + ".png", canvas.toBuffer("image/png"));
  }
  draw(canvas, img, data, true);
  save("story.png", canvas.toBuffer("image/png"));
  save(
    "brief.json",
    JSON.stringify({ ...data, prompts: prompts(data) }, null, 2),
  );
  save(
    "linkedin.json",
    JSON.stringify(
      posts(data)
        .slice(0, 3)
        .map((p, i) => ({ ...p, file: [null, "ad-1.png", "motion.mp4"][i] })),
      null,
      2,
    ),
  );
  const fps = 24;
  const ff = spawn(
    "ffmpeg",
    [
      "-n",
      "-loglevel",
      "error",
      "-f",
      "rawvideo",
      "-pix_fmt",
      "rgba",
      "-s",
      "1080x1920",
      "-r",
      String(fps),
      "-i",
      "-",
      "-frames:v",
      String(fps * 7),
      "-an",
      "-c:v",
      "libx264",
      "-threads",
      "3",
      "-crf",
      "18",
      "-pix_fmt",
      "yuv420p",
      "-movflags",
      "+faststart",
      path.join(folder, "motion.mp4"),
    ],
    { stdio: ["pipe", "ignore", "inherit"] },
  );
  const result = once(ff, "close");
  ff.stdin.on("error", () => {});
  for (let f = 0; f < fps * 7; f++) {
    draw(canvas, img, data, true, f / fps);
    if (!ff.stdin.write(canvas.data()))
      await Promise.race([
        once(ff.stdin, "drain"),
        result.then(() => {
          throw Error("Encoder stopped");
        }),
      ]);
  }
  ff.stdin.end();
  const [status] = await result;
  if (status !== 0) throw Error("Check FFmpeg or choose a fresh directory");
}
render().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
