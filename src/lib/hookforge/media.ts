// Browser-only media helpers: probing files, scene-cut detection, OCR and rendering.
import { DEFAULT_CUT_SECONDS, MAX_OUTPUT_SECONDS, clampCut, hookSourceTime } from "./batch";
import type { CaptionStyle, MediaItem, MediaKind } from "./types";

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

export function kindOf(file: File): MediaKind | null {
  if (file.type.startsWith("image/")) return "image";
  if (file.type.startsWith("video/")) return "video";
  if (file.type.startsWith("audio/")) return "audio";
  return null;
}

function waitEvent(el: HTMLMediaElement, ev: string, timeout = 15000): Promise<void> {
  return new Promise((resolve, reject) => {
    const t = window.setTimeout(() => {
      cleanup();
      reject(new Error(`Tempo esgotado aguardando ${ev}`));
    }, timeout);
    const ok = () => {
      cleanup();
      resolve();
    };
    const fail = () => {
      cleanup();
      reject(new Error("Não foi possível ler o arquivo de mídia"));
    };
    const cleanup = () => {
      window.clearTimeout(t);
      el.removeEventListener(ev, ok);
      el.removeEventListener("error", fail);
    };
    el.addEventListener(ev, ok, { once: true });
    el.addEventListener("error", fail, { once: true });
  });
}

function makeVideo(url: string): HTMLVideoElement {
  const v = document.createElement("video");
  v.src = url;
  v.muted = true;
  v.playsInline = true;
  v.preload = "auto";
  return v;
}

async function seek(v: HTMLVideoElement, t: number) {
  if (Math.abs(v.currentTime - t) < 0.001 && v.readyState >= 2) return;
  const p = waitEvent(v, "seeked");
  v.currentTime = t;
  await p;
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Imagem inválida"));
    img.src = url;
  });
}

function thumbFrom(source: CanvasImageSource, w: number, h: number): string {
  const maxW = 240;
  const scale = Math.min(1, maxW / w);
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w * scale));
  c.height = Math.max(1, Math.round(h * scale));
  c.getContext("2d")?.drawImage(source, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.72);
}

/** Reads duration, size and a thumbnail from an uploaded file. */
export async function probeFile(file: File, kind: MediaKind): Promise<MediaItem> {
  const url = URL.createObjectURL(file);
  const base: MediaItem = {
    id: uid(),
    name: file.name,
    kind,
    url,
    size: file.size,
    duration: 0,
    width: 0,
    height: 0,
    thumb: null,
    selected: false,
  };
  if (kind === "image") {
    const img = await loadImage(url);
    return { ...base, width: img.naturalWidth, height: img.naturalHeight, thumb: thumbFrom(img, img.naturalWidth, img.naturalHeight) };
  }
  if (kind === "audio") {
    const a = document.createElement("audio");
    a.preload = "metadata";
    a.src = url;
    await waitEvent(a, "loadedmetadata");
    return { ...base, duration: a.duration };
  }
  const v = makeVideo(url);
  await waitEvent(v, "loadeddata");
  const duration = Number.isFinite(v.duration) ? v.duration : 0;
  await seek(v, Math.min(0.3, duration / 2));
  const thumb = thumbFrom(v, v.videoWidth, v.videoHeight);
  v.removeAttribute("src");
  v.load();
  return { ...base, duration, width: v.videoWidth, height: v.videoHeight, thumb };
}

/**
 * Finds the first hard scene change (where the hook ends) by comparing tiny frames.
 * Falls back to DEFAULT_CUT_SECONDS when the video has no clear cut.
 */
export async function detectCut(url: string, duration: number, onProgress?: (p: number) => void): Promise<number> {
  const v = makeVideo(url);
  await waitEvent(v, "loadeddata");
  const W = 48;
  const H = 27;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  if (!ctx) return clampCut(DEFAULT_CUT_SECONDS, duration);
  const end = Math.min(duration - 0.3, 12);
  const step = 0.2;
  let prev: Uint8ClampedArray | null = null;
  let best = { t: -1, score: 0 };
  const scores: number[] = [];
  for (let t = 0.1; t <= end; t += step) {
    await seek(v, t);
    ctx.drawImage(v, 0, 0, W, H);
    const data = ctx.getImageData(0, 0, W, H).data;
    if (prev) {
      let diff = 0;
      for (let i = 0; i < data.length; i += 4) {
        diff += Math.abs((data[i] ?? 0) - (prev[i] ?? 0)) + Math.abs((data[i + 1] ?? 0) - (prev[i + 1] ?? 0)) + Math.abs((data[i + 2] ?? 0) - (prev[i + 2] ?? 0));
      }
      const score = diff / (W * H * 3 * 255);
      scores.push(score);
      if (t > 0.6 && score > best.score) best = { t, score };
    }
    prev = data;
    onProgress?.(Math.min(1, t / end));
  }
  v.removeAttribute("src");
  v.load();
  const avg = scores.reduce((a, b) => a + b, 0) / Math.max(1, scores.length);
  if (best.t > 0 && best.score > 0.12 && best.score > avg * 2.5) {
    return clampCut(Math.round((best.t - step / 2) * 10) / 10, duration);
  }
  return clampCut(DEFAULT_CUT_SECONDS, duration);
}

type OcrBox = { x0: number; y0: number; x1: number; y1: number };
type OcrLine = { text: string; confidence: number; bbox: OcrBox };
type OcrResult = { data: { text: string; blocks?: { paragraphs?: { lines?: OcrLine[] }[] }[] | null } };
type OcrWorker = { recognize: (img: HTMLCanvasElement, opts?: object, output?: object) => Promise<OcrResult> };
let workerPromise: Promise<OcrWorker> | null = null;

function getOcrWorker(): Promise<OcrWorker> {
  if (!workerPromise) {
    workerPromise = import("tesseract.js").then(async (mod) => {
      const w = await mod.createWorker("por");
      return w as unknown as OcrWorker;
    });
    workerPromise.catch(() => {
      workerPromise = null;
    });
  }
  return workerPromise;
}

export function cleanOcrText(raw: string): string {
  return raw
    .split("\n")
    .map((l) => l.replace(/[|_~^`¨<>«»{}\[\]]/g, "").replace(/\s+/g, " ").trim())
    .filter((l) => l.length >= 2 && /[A-Za-zÀ-ÿ]{2,}/.test(l))
    .filter((l, i, arr) => arr.findIndex((x) => x.toLowerCase() === l.toLowerCase()) === i)
    .join("\n")
    .trim();
}

/** Reads the hook caption (on-screen text) and measures where and how it was drawn. */
export async function readCaption(url: string, at: number): Promise<{ text: string; style: CaptionStyle | null }> {
  const v = makeVideo(url);
  await waitEvent(v, "loadeddata");
  await seek(v, Math.max(0.1, at));
  const scale = Math.min(2, 1400 / Math.max(1, v.videoWidth));
  const c = document.createElement("canvas");
  c.width = Math.round(v.videoWidth * scale);
  c.height = Math.round(v.videoHeight * scale);
  const ctx = c.getContext("2d", { willReadFrequently: true });
  let original: Uint8ClampedArray | null = null;
  if (ctx) {
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(v, 0, 0, c.width, c.height);
    const img = ctx.getImageData(0, 0, c.width, c.height);
    original = new Uint8ClampedArray(img.data);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const g = 0.299 * (d[i] ?? 0) + 0.587 * (d[i + 1] ?? 0) + 0.114 * (d[i + 2] ?? 0);
      const v2 = Math.max(0, Math.min(255, (g - 128) * 1.6 + 128));
      d[i] = d[i + 1] = d[i + 2] = v2;
    }
    ctx.putImageData(img, 0, 0);
  }
  v.removeAttribute("src");
  v.load();
  const worker = await getOcrWorker();
  const { data } = await worker.recognize(c, {}, { text: true, blocks: true });
  const lines = (data.blocks ?? []).flatMap((b) => (b.paragraphs ?? []).flatMap((p) => p.lines ?? []));
  // Keep only confident lines so background noise doesn't become fake caption text.
  const good = lines.filter((l) => l.confidence >= 60 && cleanOcrText(l.text));
  if (!lines.length) return { text: cleanOcrText(data.text), style: null };
  const text = cleanOcrText(good.map((l) => l.text).join("\n"));
  if (!good.length || !text) return { text, style: null };
  const y0 = Math.min(...good.map((l) => l.bbox.y0));
  const y1 = Math.max(...good.map((l) => l.bbox.y1));
  const lineH = good.reduce((a, l) => a + (l.bbox.y1 - l.bbox.y0), 0) / good.length / c.height;
  return { text, style: { y: (y0 + y1) / 2 / c.height, lineH, color: original ? sampleTextColor(original, c.width, good.map((l) => l.bbox)) : "rgb(255,255,255)" } };
}

/** Picks the caption's text colour: the bright pixels inside the text boxes, unless the text sat on a light box. */
function sampleTextColor(px: Uint8ClampedArray, w: number, boxes: OcrBox[]): string {
  let n = 0;
  let bright = 0;
  let r = 0;
  let g = 0;
  let b = 0;
  for (const bx of boxes) {
    for (let y = bx.y0; y < bx.y1; y += 2) {
      for (let x = bx.x0; x < bx.x1; x += 2) {
        const i = (y * w + x) * 4;
        const R = px[i] ?? 0, G = px[i + 1] ?? 0, B = px[i + 2] ?? 0;
        n++;
        if (Math.max(R, G, B) > 170) {
          bright++;
          r += R; g += G; b += B;
        }
      }
    }
  }
  if (!bright || bright / Math.max(1, n) > 0.5) return "rgb(255,255,255)";
  return `rgb(${Math.round(r / bright)},${Math.round(g / bright)},${Math.round(b / bright)})`;
}

function pickMime(): string {
  const options = [
    "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
    "video/mp4",
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm",
  ];
  return options.find((m) => typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(m)) ?? "video/webm";
}

function drawCover(ctx: CanvasRenderingContext2D, src: CanvasImageSource, sw: number, sh: number, W: number, H: number, zoom = 1) {
  if (!sw || !sh) return;
  const scale = Math.max(W / sw, H / sh) * zoom;
  const dw = sw * scale;
  const dh = sh * scale;
  ctx.drawImage(src, (W - dw) / 2, (H - dh) / 2, dw, dh);
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const lines: string[] = [];
  for (const para of text.split("\n")) {
    let line = "";
    for (const word of para.split(" ")) {
      const test = line ? `${line} ${word}` : word;
      if (ctx.measureText(test).width > maxW && line) {
        lines.push(line);
        line = word;
      } else line = test;
    }
    if (line) lines.push(line);
  }
  return lines;
}

/** Draws the caption as clean outlined text (no box), where the original caption was. */
export function drawCaption(ctx: CanvasRenderingContext2D, caption: string, W: number, H: number, style?: CaptionStyle | null) {
  const text = caption.trim();
  if (!text) return;
  const fs = Math.round(Math.max(W * 0.04, Math.min(W * 0.085, style ? style.lineH * H * 1.15 : W * 0.058)));
  ctx.save();
  ctx.font = `800 ${fs}px "Helvetica Neue", Arial, system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const lines = wrapLines(ctx, text, W * 0.86);
  const lh = fs * 1.25;
  const blockH = lines.length * lh;
  const cy = (style?.y ?? 0.22) * H;
  const top = Math.max(H * 0.04, Math.min(H * 0.96 - blockH, cy - blockH / 2));
  ctx.lineJoin = "round";
  ctx.miterLimit = 2;
  ctx.lineWidth = Math.max(2, fs * 0.16);
  ctx.strokeStyle = "rgba(0,0,0,0.9)";
  ctx.shadowColor = "rgba(0,0,0,0.55)";
  ctx.shadowBlur = fs * 0.25;
  ctx.shadowOffsetY = fs * 0.05;
  ctx.fillStyle = style?.color ?? "#ffffff";
  lines.forEach((l, i) => {
    const y = top + lh * i + lh / 2;
    ctx.strokeText(l, W / 2, y);
  });
  ctx.shadowColor = "transparent";
  lines.forEach((l, i) => ctx.fillText(l, W / 2, top + lh * i + lh / 2));
  ctx.restore();
}

export interface RenderInput {
  hook: MediaItem;
  mined: MediaItem;
  audio: MediaItem | null;
  caption: string;
  captionStyle?: CaptionStyle | null;
  cut: number;
  signal: AbortSignal;
  onProgress: (p: number) => void;
}

/**
 * Builds the final video in real time: the model's photo/video replaces the original hook
 * (0 → cut) with the caption on top, then the original video continues untouched from the cut.
 */
export async function renderComposite({ hook, mined, audio, caption, captionStyle, cut, signal, onProgress }: RenderInput): Promise<{ blob: Blob; mime: string; duration: number }> {
  const srcW = mined.width || 720;
  const srcH = mined.height || 1280;
  const scale = Math.min(1, 720 / srcW);
  const W = Math.round((srcW * scale) / 2) * 2;
  const H = Math.round((srcH * scale) / 2) * 2;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas indisponível");

  const memeVideo = document.createElement("video");
  memeVideo.src = mined.url;
  memeVideo.playsInline = true;
  memeVideo.preload = "auto";
  await waitEvent(memeVideo, "loadeddata");
  await seek(memeVideo, cut);

  let hookVideo: HTMLVideoElement | null = null;
  let hookImage: HTMLImageElement | null = null;
  if (hook.kind === "video") {
    hookVideo = document.createElement("video");
    hookVideo.src = hook.url;
    hookVideo.playsInline = true;
    hookVideo.loop = true;
    hookVideo.playbackRate = 1;
    hookVideo.preload = "auto";
    await waitEvent(hookVideo, "loadeddata");
    await seek(hookVideo, 0);
  } else {
    hookImage = await loadImage(hook.url);
  }

  let audioEl: HTMLAudioElement | null = null;
  if (audio) {
    audioEl = document.createElement("audio");
    audioEl.src = audio.url;
    audioEl.preload = "auto";
    await waitEvent(audioEl, "canplay");
  }

  // The mined video's original soundtrack plays from 0s to the end, under the hook too.
  memeVideo.muted = true;
  if (hookVideo) hookVideo.muted = true;
  const origAudio = document.createElement("audio");
  origAudio.src = mined.url;
  origAudio.preload = "auto";
  await waitEvent(origAudio, "canplay");

  const ac = new AudioContext();
  await ac.resume();
  const dest = ac.createMediaStreamDestination();
  const origGain = ac.createGain();
  origGain.connect(dest);
  ac.createMediaElementSource(origAudio).connect(origGain);
  if (audioEl) {
    ac.createMediaElementSource(audioEl).connect(dest);
    origGain.gain.value = 0;
  }

  const memeEnd = Math.min(memeVideo.duration, cut + (MAX_OUTPUT_SECONDS - cut));
  const total = cut + Math.max(0, memeEnd - cut);

  const mime = pickMime();
  const stream = new MediaStream([...canvas.captureStream(30).getVideoTracks(), ...dest.stream.getAudioTracks()]);
  const recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 5_000_000 });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);

  const cleanup = () => {
    [memeVideo, hookVideo, audioEl, origAudio].forEach((el) => {
      if (!el) return;
      el.pause();
      el.removeAttribute("src");
      el.load();
    });
    stream.getTracks().forEach((t) => t.stop());
    void ac.close();
  };

  return new Promise((resolve, reject) => {
    let phase: "hook" | "meme" = "hook";
    let start = 0;
    let raf = 0;
    let finished = false;

    const finish = (err?: Error) => {
      if (finished) return;
      finished = true;
      cancelAnimationFrame(raf);
      signal.removeEventListener("abort", onAbort);
      recorder.onstop = () => {
        cleanup();
        if (err) reject(err);
        else {
          const type = mime.split(";")[0] ?? mime;
          resolve({ blob: new Blob(chunks, { type }), mime: type, duration: total });
        }
      };
      if (recorder.state !== "inactive") recorder.stop();
      else recorder.onstop?.(new Event("stop"));
    };
    const onAbort = () => finish(new DOMException("Cancelado", "AbortError"));
    signal.addEventListener("abort", onAbort);

    const frame = () => {
      if (finished) return;
      const elapsed = (performance.now() - start) / 1000;
      ctx.fillStyle = "#000";
      ctx.fillRect(0, 0, W, H);
      if (phase === "hook") {
        if (hookVideo) {
          // Loop a short clip / cut a long one, never changing speed; keep it in step with the clock.
          const want = Math.min(elapsed, cut);
          const expected = hookSourceTime(want, hookVideo.duration);
          if (Math.abs(hookVideo.currentTime - expected) > 0.3 && Math.abs(hookVideo.currentTime - expected) < hookVideo.duration - 0.3) hookVideo.currentTime = expected;
        }
        if (hookVideo) drawCover(ctx, hookVideo, hookVideo.videoWidth, hookVideo.videoHeight, W, H);
        else if (hookImage) drawCover(ctx, hookImage, hookImage.naturalWidth, hookImage.naturalHeight, W, H, 1 + 0.06 * Math.min(1, elapsed / Math.max(cut, 0.1)));
        drawCaption(ctx, caption, W, H, captionStyle);
        if (elapsed >= cut) {
          phase = "meme";
          hookVideo?.pause();
          if (Math.abs(origAudio.currentTime - cut) > 0.15) origAudio.currentTime = cut;
          void memeVideo.play().catch((e: unknown) => finish(e instanceof Error ? e : new Error(String(e))));
        }
      } else {
        drawCover(ctx, memeVideo, memeVideo.videoWidth, memeVideo.videoHeight, W, H);
        if (memeVideo.ended || memeVideo.currentTime >= memeEnd - 0.03) {
          onProgress(1);
          finish();
          return;
        }
      }
      onProgress(Math.min(0.99, elapsed / Math.max(0.1, total)));
      raf = requestAnimationFrame(frame);
    };

    memeVideo.onerror = () => finish(new Error("Falha ao reproduzir o vídeo minerado"));
    recorder.start(250);
    start = performance.now();
    void hookVideo?.play();
    origAudio.currentTime = 0;
    void origAudio.play();
    if (audioEl) {
      audioEl.currentTime = 0;
      void audioEl.play();
    }
    raf = requestAnimationFrame(frame);
  });
}
