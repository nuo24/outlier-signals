(() => {
  const { base, choices, draw, prompts, posts } = window.OutlierCreative;
  const get = (id) => document.getElementById("cr" + id),
    all = (q) => [...document.querySelectorAll("#creative " + q)];
  const canvas = get("Canvas"),
    video = get("Video"),
    queue = [],
    edits = new Map();
  let pic,
    mode = "static",
    frame = 0,
    recording = false,
    loaded = false,
    photoId = 0;
  const fields = {
    Brand: "brand",
    Theme: "theme",
    Scene: "subject",
    Audience: "audience",
    Hook: "hook",
    Pay: "payoff",
    Cta: "cta",
    Color: "accent",
  };
  const data = () =>
    Object.fromEntries(
      Object.entries(fields).map(([k, v]) => [v, get(k).value.trim()]),
    );
  const msg = (s) => (get("Msg").textContent = s);
  const onSite = () => location.hash === "#creative";
  const loadFields = (d) => {
    for (const [k, v] of Object.entries(fields))
      if (v in d) get(k).value = d[v];
  };
  const movie = () =>
    (mode === "motion" && get("Kind").value !== "local") ||
    (mode === "social" && get("Type").value === "3");
  function download(url, name) {
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
  }
  function save(blob, name) {
    if (!blob) return msg("Could not export this file.");
    const url = URL.createObjectURL(blob);
    download(url, name);
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
  const json = (d, name) =>
    save(
      new Blob([JSON.stringify(d, null, 2)], { type: "application/json" }),
      name,
    );
  async function copy(id) {
    const target = get(id);
    try {
      await navigator.clipboard.writeText(target.value);
      msg("Copied to clipboard.");
    } catch {
      target.select();
      msg("Text selected. Use your device’s Copy command.");
    }
  }
  function updatePost() {
    const i = get("Type").value;
    get("Post").value = edits.get(i) ?? posts(data())[i].text;
  }
  function stop() {
    if (recording) return;
    cancelAnimationFrame(frame);
    frame = 0;
    get("Play").textContent = "Play edit";
  }
  function render() {
    if (recording) return;
    stop();
    msg("");
    const d = data(),
      vertical = mode === "motion" || movie() || get("Ratio").value === "story",
      fixed = movie(),
      ai = mode === "social" || get("Kind").value === "ai";
    get("Script").value = prompts(d)[get("Recipe").value];
    updatePost();
    get("Ratio").hidden = mode === "motion" || fixed;
    get("Play").hidden = mode !== "motion" || fixed;
    canvas.hidden = fixed;
    video.hidden = !fixed;
    get("Size").textContent = vertical ? "1080 × 1920" : "1080 × 1350";
    get("Source").textContent = fixed
      ? ai
        ? "Higgsfield · AI animation"
        : "Silent · Type in motion"
      : pic?.user
        ? "Your local photo"
        : "AI styling · N8 Finds";
    get("Record").textContent = fixed ? "Download MP4 ↓" : "Export this edit";
    get("MovieNote").textContent = fixed
      ? ai
        ? "The dress code · 11.6 s. Original rooftop comedy with dialogue and captions. This finished example stays fixed."
        : "A fixed copy of the demo’s silent edit. Choose Live titles to use your own copy."
      : "Silent motion typography. Keep the tab visible for 7 seconds. Output depends on browser recording support.";
    if (fixed) {
      const src = ai ? "creative/dress-code.mp4" : "creative/motion.mp4";
      if (video.getAttribute("src") !== src) {
        video.pause();
        video.poster = ai ? "creative/poster.jpg" : "creative/story.jpg";
        video.src = src;
      }
    } else video.pause();
    if (pic) {
      if (!fixed) draw(canvas, pic, d, vertical);
      all("#crOptions canvas").forEach((c, i) => {
        if (c.photoId !== photoId) {
          draw(c, pic, { ...base, ...choices[i] });
          c.photoId = photoId;
        }
        c.parentNode.setAttribute(
          "aria-pressed",
          String(i === +get("Style").value),
        );
      });
    }
    if ([d.hook, d.payoff].some((s) => s.split("\n").length > 3))
      msg("Only three lines per field fit. Shorten before export.");
  }
  function switchTo(tab) {
    if (recording) return;
    mode = tab;
    all("[data-mode]").forEach((b) =>
      b.setAttribute("aria-pressed", String(tab === b.dataset.mode)),
    );
    all("[data-tool]").forEach((el) => (el.hidden = el.dataset.tool !== tab));
    render();
  }
  function choose(i) {
    get("Style").value = i;
    loadFields(choices[i]);
    render();
  }
  async function photo(file) {
    const id = ++photoId;
    if (
      file &&
      (!["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
        file.size > 15e6)
    )
      return msg("Use a JPG, PNG or WebP below 15 MB.");
    const img = new Image();
    img.user = !!file;
    img.src = file ? URL.createObjectURL(file) : "creative/rooftop.jpg";
    try {
      await img.decode();
      if (id === photoId) {
        pic = img;
        render();
      }
    } catch {
      msg("Cannot open this image. Try a smaller JPEG.");
    } finally {
      if (file) URL.revokeObjectURL(img.src);
    }
  }
  function animate(done) {
    const t0 = performance.now(),
      d = data(),
      image = pic;
    const tick = (t) => {
      const elapsed = (t - t0) / 1000;
      if (elapsed >= 7 || !onSite() || document.hidden) {
        done(elapsed >= 7);
        return;
      }
      draw(canvas, image, d, true, elapsed);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
  }
  function record() {
    if (movie())
      return download(video.src, video.getAttribute("src").split("/").pop());
    if (!pic || recording) return;
    if (!window.MediaRecorder || !canvas.captureStream)
      return msg("Recording unavailable. Use the offline MP4 renderer.");
    const mime = [
      "video/mp4;codecs=avc1.42E028",
      "video/webm;codecs=vp9",
      "video/webm",
    ].find((v) => MediaRecorder.isTypeSupported(v));
    if (!mime) return msg("Use the offline MP4 renderer on this device.");
    stop();
    const stream = canvas.captureStream(24),
      parts = [];
    let ok = false;
    const lock = (state) => {
      recording = state;
      all("button,textarea,input,select").forEach(
        (el) => (el.disabled = state),
      );
      get("Json").disabled = state || !queue.length;
    };
    const cleanup = () => {
      stream.getTracks().forEach((t) => t.stop());
      lock(false);
      render();
    };
    try {
      const recorder = new MediaRecorder(stream, {
        mimeType: mime,
        videoBitsPerSecond: 6500000,
      });
      recorder.ondataavailable = (e) => {
        if (e.data.size) parts.push(e.data);
      };
      recorder.onstop = () => {
        cleanup();
        if (ok && parts.length)
          save(
            new Blob(parts, { type: mime }),
            mime.includes("mp4") ? "motion.mp4" : "motion.webm",
          );
        else msg("Export interrupted. Keep this tab in front and retry.");
      };
      recorder.start();
      lock(true);
      msg("Recording the seven-second edit…");
      animate((complete) => {
        ok = complete;
        if (recorder.state !== "inactive") recorder.stop();
      });
    } catch {
      cleanup();
      msg("Couldn’t record in this browser. Use the offline renderer.");
    }
  }
  function showQueue() {
    get("Queue").replaceChildren();
    get("Json").disabled = !queue.length;
    queue.forEach((q, i) => {
      const li = document.createElement("li"),
        btn = document.createElement("button");
      li.textContent = q.type + " · " + new Date(q.dueAt).toLocaleString();
      btn.textContent = "Remove";
      btn.onclick = () => {
        queue.splice(i, 1);
        showQueue();
      };
      li.append(btn);
      get("Queue").append(li);
    });
  }
  function init() {
    loaded = true;
    loadFields(base);
    choices.forEach((v, i) => {
      const b = document.createElement("button"),
        thumb = document.createElement("canvas"),
        s = document.createElement("span"),
        sub = document.createElement("small");
      s.textContent = v.label;
      sub.textContent = v.hook.replaceAll("\n", " ");
      s.append(sub);
      b.append(thumb, s);
      b.onclick = () => choose(i);
      get("Options").append(b);
    });
    all("[data-mode],[data-jump]").forEach(
      (b) => (b.onclick = () => switchTo(b.dataset.mode || b.dataset.jump)),
    );
    Object.keys(fields).forEach((k) => (get(k).oninput = render));
    get("Style").onchange = (e) => choose(+e.target.value);
    get("Photo").onchange = (e) => {
      if (e.target.files[0]) photo(e.target.files[0]);
    };
    get("Reset").onclick = () => {
      loadFields(base);
      get("Style").value = 0;
      get("Photo").value = "";
      get("Ratio").value = "feed";
      photo();
      switchTo("static");
    };
    for (const k of ["Ratio", "Recipe", "Kind"]) get(k).onchange = render;
    get("Png").onclick = () => {
      if (pic)
        canvas.toBlob((b) =>
          save(b, "ad-" + (Number(get("Style").value) + 1) + ".png"),
        );
    };
    get("Brief").onclick = () =>
      json({ ...data(), prompts: prompts(data()) }, "brief.json");
    get("Play").onclick = () => {
      if (frame) return render();
      if (!pic) return;
      get("Play").textContent = "Stop";
      animate(render);
    };
    get("Record").onclick = record;
    get("CopyScript").onclick = () => copy("Script");
    get("CopyPost").onclick = () => copy("Post");
    get("Post").oninput = (e) => edits.set(get("Type").value, e.target.value);
    get("Regen").onclick = () => {
      edits.delete(get("Type").value);
      updatePost();
    };
    get("Type").onchange = render;
    get("Add").onclick = () => {
      const type = posts(data())[get("Type").value].type,
        date = new Date(get("When").value),
        text = get("Post").value.trim();
      if (!text || !(date > Date.now()))
        return msg("Enter copy and choose a future time.");
      const dueAt = date.toISOString();
      if (queue.some((q) => q.dueAt === dueAt || q.text === text))
        return msg("That time or draft is already in this queue.");
      const file =
        get("Type").value === "3"
          ? "dress-code.mp4"
          : type === "text"
            ? null
            : type === "image"
              ? "ad-" + (+get("Style").value + 1) + ".png"
              : "motion.mp4";
      queue.push({ type, text, dueAt, file });
      showQueue();
      msg("Draft saved in this tab. Nothing scheduled.");
    };
    get("Json").onclick = () => json(queue, "linkedin.json");
    switchTo("static");
    photo();
  }
  function route() {
    if (onSite()) {
      document.title = "OUTLIER Creative · Campaign studio";
      if (!loaded) init();
    } else {
      stop();
      video.pause();
    }
  }
  window.addEventListener("hashchange", route);
  route();
})();
