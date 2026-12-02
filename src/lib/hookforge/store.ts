import { useSyncExternalStore } from "react";
import { toast } from "sonner";
import { MAX_ITEMS, acceptedCount, clampCut, drawAudios, isReadyForBatch, pairJobs, selectedOnly } from "./batch";
import { detectCut, kindOf, probeFile, readCaption, renderComposite, uid } from "./media";
import type { AppState, GeneratedVideo, MediaItem, MinedVideo } from "./types";

const initial: AppState = {
  hooks: [],
  mined: [],
  audios: [],
  generated: [],
  batch: { running: false, total: 0, done: 0, cancelRequested: false, startedAt: null, finishedAt: null },
  activeMinedId: null,
  activeGeneratedId: null,
  playhead: 0,
  cutEditing: false,
};

let state: AppState = initial;
const listeners = new Set<() => void>();

export function getState() {
  return state;
}

function set(patch: Partial<AppState> | ((s: AppState) => Partial<AppState>)) {
  const p = typeof patch === "function" ? patch(state) : patch;
  state = { ...state, ...p };
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useHF<T>(selector: (s: AppState) => T): T {
  return useSyncExternalStore(subscribe, () => selector(state), () => selector(initial));
}

const updateMined = (id: string, patch: Partial<MinedVideo>) =>
  set((s) => ({ mined: s.mined.map((m) => (m.id === id ? { ...m, ...patch } : m)) }));
const updateGenerated = (id: string, patch: Partial<GeneratedVideo>) =>
  set((s) => ({ generated: s.generated.map((g) => (g.id === id ? { ...g, ...patch } : g)) }));

type Bin = "hooks" | "mined" | "audios";
const binLabel: Record<Bin, string> = { hooks: "ganchos", mined: "vídeos", audios: "áudios" };

async function ingest(files: File[], bin: Bin, accept: (k: string) => boolean): Promise<MediaItem[]> {
  const valid = files.filter((f) => {
    const k = kindOf(f);
    return k && accept(k);
  });
  if (valid.length < files.length) toast.warning(`${files.length - valid.length} arquivo(s) ignorado(s): formato não suportado.`);
  const room = acceptedCount(state[bin].length, valid.length);
  if (room < valid.length) toast.warning(`Limite de ${MAX_ITEMS} ${binLabel[bin]} atingido. ${valid.length - room} arquivo(s) não importado(s).`);
  const out: MediaItem[] = [];
  for (const f of valid.slice(0, room)) {
    try {
      out.push(await probeFile(f, kindOf(f) === "image" ? "image" : bin === "audios" ? "audio" : "video"));
    } catch {
      toast.error(`Não foi possível ler “${f.name}”.`);
    }
  }
  return out;
}

export async function addHooks(files: File[]) {
  const items = await ingest(files, "hooks", (k) => k === "image" || k === "video");
  if (!items.length) return;
  set((s) => ({ hooks: [...s.hooks, ...items] }));
  toast.success(`${items.length} gancho(s) importado(s).`);
}

export async function addAudios(files: File[]) {
  const items = await ingest(files, "audios", (k) => k === "audio" || k === "video");
  if (!items.length) return;
  set((s) => ({ audios: [...s.audios, ...items.map((i) => ({ ...i, kind: "audio" as const }))] }));
  toast.success(`${items.length} áudio(s) adicionado(s).`);
}

export async function addMined(files: File[]) {
  const items = await ingest(files, "mined", (k) => k === "video");
  if (!items.length) return;
  const mined: MinedVideo[] = items.map((i) => ({ ...i, status: "pendente", cut: null, caption: "", audioId: null }));
  set((s) => ({ mined: [...s.mined, ...mined], activeMinedId: s.activeMinedId ?? mined[0]?.id ?? null }));
  toast.success(`${items.length} vídeo(s) importado(s). Minerando gancho e legenda…`);
  for (const m of mined) await mineVideo(m.id);
}

/** Detects the hook (scene cut) and reads its caption with OCR. */
export async function mineVideo(id: string) {
  const m = state.mined.find((x) => x.id === id);
  if (!m) return;
  updateMined(id, { status: "minerando", error: undefined });
  try {
    const cut = await detectCut(m.url, m.duration);
    if (!state.mined.some((x) => x.id === id)) return;
    updateMined(id, { cut });
    let caption = "";
    let captionStyle: MinedVideo["captionStyle"] = null;
    try {
      ({ text: caption, style: captionStyle } = await readCaption(m.url, Math.min(cut / 2, 1.2)));
    } catch {
      toast.warning(`OCR indisponível para “${m.name}”. Digite a legenda manualmente.`);
    }
    if (!state.mined.some((x) => x.id === id)) return;
    updateMined(id, { caption, captionStyle, status: "conferir" });
  } catch (e) {
    updateMined(id, { status: "erro", error: e instanceof Error ? e.message : "Falha na mineração" });
  }
}

export async function rerunOcr(id: string) {
  const m = state.mined.find((x) => x.id === id);
  if (!m) return;
  updateMined(id, { status: "minerando" });
  try {
    const { text: caption, style: captionStyle } = await readCaption(m.url, Math.min((m.cut ?? 2) / 2, 1.2));
    updateMined(id, { caption, captionStyle, status: "conferir" });
    toast.success("Legenda lida novamente.");
  } catch {
    updateMined(id, { status: "conferir" });
    toast.error("Não foi possível ler a legenda.");
  }
}

export function setCaption(id: string, caption: string) {
  const m = state.mined.find((x) => x.id === id);
  if (!m) return;
  updateMined(id, { caption, status: m.status === "confirmado" ? "conferir" : m.status });
}

export function confirmCaption(id: string) {
  const m = state.mined.find((x) => x.id === id);
  if (!m || m.status === "minerando" || m.status === "pendente") return;
  updateMined(id, { status: "confirmado" });
  set((s) => ({ generated: s.generated.map((g) => (g.minedId === id ? { ...g, caption: m.caption } : g)) }));
  toast.success("Legenda salva e confirmada.");
}

export function applyCaptionToAll(id: string) {
  const m = state.mined.find((x) => x.id === id);
  if (!m) return;
  set((s) => ({ mined: s.mined.map((x) => (isReadyForBatch(x) ? { ...x, caption: m.caption, status: "conferir" } : x)) }));
  toast.success("Legenda aplicada a todos os vídeos minerados.");
}

export const setActiveMined = (id: string | null) => set({ activeMinedId: id });
export const setActiveGenerated = (id: string | null) => set({ activeGeneratedId: id, playhead: 0, cutEditing: false });
export const setPlayhead = (t: number) => set({ playhead: t });
export const setCutEditing = (v: boolean) => set({ cutEditing: v });

export function toggleSelect(bin: Bin, id: string) {
  set((s) => ({ [bin]: (s[bin] as MediaItem[]).map((i) => (i.id === id ? { ...i, selected: !i.selected } : i)) }) as Partial<AppState>);
}

export function selectAll(bin: Bin) {
  set((s) => {
    const list = s[bin] as MediaItem[];
    const all = list.length > 0 && list.every((i) => i.selected);
    return { [bin]: list.map((i) => ({ ...i, selected: !all })) } as Partial<AppState>;
  });
}

/** Removes selected items, or everything when nothing is selected. */
export function removeItems(bin: Bin) {
  const list = state[bin] as MediaItem[];
  const anySelected = list.some((i) => i.selected);
  const removed = list.filter((i) => !anySelected || i.selected);
  removed.forEach((i) => URL.revokeObjectURL(i.url));
  const ids = new Set(removed.map((i) => i.id));
  set((s) => {
    const next: Partial<AppState> = { [bin]: list.filter((i) => !ids.has(i.id)) } as Partial<AppState>;
    if (bin === "mined" && s.activeMinedId && ids.has(s.activeMinedId)) next.activeMinedId = null;
    if (bin === "audios") next.mined = s.mined.map((m) => (m.audioId && ids.has(m.audioId) ? { ...m, audioId: null } : m));
    return next;
  });
  if (removed.length) toast(`${removed.length} item(ns) removido(s).`);
}

export function shuffleAudios() {
  if (!state.audios.length) {
    toast.warning("Adicione áudios antes de sortear.");
    return;
  }
  const map = drawAudios(state.mined.map((m) => m.id), state.audios.map((a) => a.id));
  set((s) => ({ mined: s.mined.map((m) => ({ ...m, audioId: map[m.id] ?? null })) }));
  toast.success("Áudios sorteados para os vídeos minerados.");
}

export function useOriginalAudio() {
  set((s) => ({ mined: s.mined.map((m) => ({ ...m, audioId: null })) }));
  toast("Os vídeos usarão o áudio original.");
}

export function setGeneratedAudio(genId: string, audioId: string | null) {
  updateGenerated(genId, { audioId });
}

export function setGeneratedCut(genId: string, cut: number) {
  const g = state.generated.find((x) => x.id === genId);
  if (!g) return;
  const m = state.mined.find((x) => x.id === g.minedId);
  updateGenerated(genId, { cut: clampCut(cut, m?.duration ?? g.duration) });
}

export async function redetectCut(genId: string) {
  const g = state.generated.find((x) => x.id === genId);
  const m = g && state.mined.find((x) => x.id === g.minedId);
  if (!g || !m) return;
  const t = toast.loading("Detectando corte…");
  try {
    const cut = await detectCut(m.url, m.duration);
    updateGenerated(genId, { cut });
    updateMined(m.id, { cut });
    toast.success(`Corte detectado em ${cut.toFixed(1)}s.`, { id: t });
  } catch {
    toast.error("Não foi possível detectar o corte.", { id: t });
  }
}

export const toggleMarked = (id: string) =>
  updateGenerated(id, { marked: !state.generated.find((g) => g.id === id)?.marked });

export function markAllGenerated() {
  const all = state.generated.length > 0 && state.generated.every((g) => g.marked);
  set((s) => ({ generated: s.generated.map((g) => ({ ...g, marked: !all })) }));
}

export function removeGenerated() {
  const any = state.generated.some((g) => g.marked);
  const keep = state.generated.filter((g) => (any ? !g.marked : g.status === "renderizando"));
  state.generated.filter((g) => !keep.includes(g)).forEach((g) => g.url && URL.revokeObjectURL(g.url));
  set((s) => ({ generated: keep, activeGeneratedId: keep.some((g) => g.id === s.activeGeneratedId) ? s.activeGeneratedId : null }));
}

let controller: AbortController | null = null;

async function renderJob(genId: string): Promise<boolean> {
  const g = state.generated.find((x) => x.id === genId);
  const hook = g && state.hooks.find((h) => h.id === g.hookId);
  const mined = g && state.mined.find((m) => m.id === g.minedId);
  if (!g || !hook || !mined) {
    if (g) updateGenerated(genId, { status: "erro", error: "Arquivo de origem removido" });
    return false;
  }
  const audio = g.audioId ? (state.audios.find((a) => a.id === g.audioId) ?? null) : null;
  controller = new AbortController();
  updateGenerated(genId, { status: "renderizando", progress: 0, error: undefined });
  try {
    const out = await renderComposite({
      hook,
      mined,
      audio,
      caption: g.caption,
      captionStyle: mined.captionStyle ?? null,
      cut: g.cut,
      signal: controller.signal,
      onProgress: (p) => updateGenerated(genId, { progress: p }),
    });
    if (g.url) URL.revokeObjectURL(g.url);
    updateGenerated(genId, { status: "pronto", progress: 1, url: URL.createObjectURL(out.blob), mime: out.mime, duration: out.duration });
    return true;
  } catch (e) {
    const aborted = e instanceof DOMException && e.name === "AbortError";
    updateGenerated(genId, { status: aborted ? "cancelado" : "erro", error: aborted ? undefined : e instanceof Error ? e.message : "Falha" });
    return false;
  } finally {
    controller = null;
  }
}

export async function startBatch() {
  if (state.batch.running) return;
  const hooks = selectedOnly(state.hooks);
  if (!hooks.length) return void toast.error("Selecione ao menos uma foto ou vídeo de gancho.");
  const picked = selectedOnly(state.mined);
  if (!picked.length) return void toast.error("Selecione ao menos um vídeo minerado.");
  const ready = picked.filter(isReadyForBatch);
  if (ready.length < picked.length) return void toast.error("Aguarde a mineração dos vídeos selecionados terminar.");
  const jobs: GeneratedVideo[] = pairJobs(ready, hooks).map(({ mined, hook }, i) => ({
    id: uid(),
    name: `hookforge_${String(state.generated.length + i + 1).padStart(2, "0")}_${mined.name.replace(/\.[^.]+$/, "")}`,
    minedId: mined.id,
    hookId: hook.id,
    audioId: mined.audioId,
    caption: mined.caption,
    cut: mined.cut ?? 3,
    duration: mined.duration,
    status: "fila",
    progress: 0,
    url: null,
    mime: null,
    marked: false,
    thumb: hook.thumb,
  }));
  set((s) => ({
    generated: [...s.generated, ...jobs],
    batch: { running: true, total: jobs.length, done: 0, cancelRequested: false, startedAt: Date.now(), finishedAt: null },
  }));
  toast.success(`Lote iniciado com ${jobs.length} vídeo(s).`);
  for (const job of jobs) {
    if (state.batch.cancelRequested) {
      updateGenerated(job.id, { status: "cancelado" });
      continue;
    }
    const ok = await renderJob(job.id);
    set((s) => ({ batch: { ...s.batch, done: s.batch.done + 1 } }));
    if (ok && !state.activeGeneratedId) setActiveGenerated(job.id);
  }
  const cancelled = state.batch.cancelRequested;
  set((s) => ({ batch: { ...s.batch, running: false, finishedAt: Date.now() } }));
  if (cancelled) toast("Lote cancelado.");
  else toast.success("Lote concluído! Revise os vídeos gerados.");
}

export function cancelBatch() {
  if (!state.batch.running) return;
  set((s) => ({ batch: { ...s.batch, cancelRequested: true } }));
  controller?.abort();
}

export async function renderSelected() {
  const id = state.activeGeneratedId;
  if (!id) return void toast.error("Selecione um vídeo gerado.");
  if (state.batch.running) return void toast.warning("Aguarde o lote terminar.");
  const g = state.generated.find((x) => x.id === id);
  const m = g && state.mined.find((x) => x.id === g.minedId);
  if (g && m) updateGenerated(id, { caption: m.caption });
  set((s) => ({ batch: { ...s.batch, running: true, total: 1, done: 0, cancelRequested: false, startedAt: Date.now() } }));
  const ok = await renderJob(id);
  set((s) => ({ batch: { ...s.batch, running: false, done: 1, finishedAt: Date.now() } }));
  if (ok) toast.success("Vídeo gerado novamente.");
}
