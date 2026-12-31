const { createCanvas } = require("@napi-rs/canvas"),
  fs = require("fs");
// Template for the 10-second N8 rooftop take. The optional second argument replaces only the CTA.
const { spawnSync } = require("node:child_process");
const { resolve, join } = require("node:path");
const src = process.argv[2],
  cta = process.argv[3] || "Explore the edit";
if (!src || !fs.statSync(src).isFile() || cta.length > 26)
  throw Error("Pass a local 10s source with audio and an optional short CTA");
fs.mkdirSync("private", { recursive: true });
const dest = fs.mkdtempSync("private/film-");
const c = createCanvas(1080, 1920),
  x = c.getContext("2d"),
  lime = "#e5ff55",
  dark = "#0e1522";
function box(a, b, w, h, color) {
  x.fillStyle = color;
  x.fillRect(a, b, w, h);
}
function words(t, a, b, f, col, w = 950, align = "center") {
  x.font = f;
  x.fillStyle = col;
  x.textAlign = align;
  x.fillText(t, a, b, w);
}
const save = (s) =>
  fs.writeFileSync(join(dest, s + ".png"), c.toBuffer("image/png"));
box(54, 173, 164, 63, lime);
words("N8 FINDS", 136, 216, "900 30px Arial Black", dark, 142);
save("bug");
for (const [s, t] of [
  ["open", "What’s the dress code?"],
  ["beat", "Apparently,"],
  ["close", "I’m the dress code."],
]) {
  x.clearRect(0, 0, 1080, 1920);
  x.font = "bold 58px Arial";
  const w = x.measureText(t).width + 76;
  box(530 - w / 2, 1270, w, 108, dark);
  words(t, 530, 1343, "bold 58px Arial", s === "close" ? lime : "white");
  save(s);
}
box(0, 0, 1080, 1920, lime);
words("THE ROOFTOP EDIT", 540, 594, "bold 38px Courier", dark);
box(83, 648, 914, 5, dark);
words("N8 FINDS", 540, 905, "900 196px Arial Black", dark, 948);
words("Nailed the fit.", 540, 1086, "italic 129px Georgia", dark);
box(220, 1254, 640, 112, dark);
words(cta, 540, 1329, "bold 53px Arial", lime, 570);
save("end");

const layers = [
  ["bug", 0, 12],
  ["open", 0.12, 1.92],
  ["beat", 5.96, 6.91],
  ["close", 6.92, 8.45],
  ["end", 9.36, 12],
];
const graph = [
  "[0:v]tpad=stop_mode=clone:stop_duration=1.6[v0]",
  ...layers.map(
    ([name, a, b], i) =>
      "[v" +
      i +
      "][" +
      (i + 1) +
      ":v]overlay=0:0:enable='between(t," +
      a +
      "," +
      b +
      ")'[v" +
      (i + 1) +
      "]",
  ),
  "[0:a]afade=t=out:st=9.21:d=0.50,apad=pad_dur=1.60[sound]",
];
const out = join(dest, "dress-code.mp4");
const proc = spawnSync(
  "ffmpeg",
  [
    "-n",
    "-loglevel",
    "error",
    "-i",
    resolve(src),
    ...layers.flatMap(([k]) => ["-i", join(dest, k + ".png")]),
    "-filter_complex",
    graph.join(";"),
    "-map",
    "[v5]",
    "-map",
    "[sound]",
    "-map_metadata",
    "-1",
    "-c:v",
    "libx264",
    "-threads",
    "3",
    "-pix_fmt",
    "yuv420p",
    "-crf",
    "19",
    "-movflags",
    "+faststart",
    "-c:a",
    "aac",
    "-b:a",
    "160k",
    out,
  ],
  { stdio: "inherit" },
);
if (proc.status !== 0)
  throw Error("Inspect the source dimensions, audio and FFmpeg installation.");
console.log(out);
