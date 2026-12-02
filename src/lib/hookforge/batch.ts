import type { AppState, MinedVideo } from "./types";

/** Each bin (ganchos, vídeos minerados, áudios) accepts at most this many files. */
export const MAX_ITEMS = 10;

/** Longest output the in-browser renderer produces, in seconds. */
export const MAX_OUTPUT_SECONDS = 60;

/** Hook length used when no scene cut is found. */
export const DEFAULT_CUT_SECONDS = 3;

/** How many of the incoming files fit in a bin that already holds `current`. */
export function acceptedCount(current: number, incoming: number, max = MAX_ITEMS): number {
  return Math.max(0, Math.min(incoming, max - current));
}

/** A mined video can enter a batch once its hook and caption were detected. */
export function isReadyForBatch(m: Pick<MinedVideo, "status">): boolean {
  return m.status === "conferir" || m.status === "confirmado";
}

/** Pairs every ready mined video with a hook, cycling through the hooks in order. */
export function pairJobs<M extends { id: string }, H extends { id: string }>(
  mined: M[],
  hooks: H[],
): { mined: M; hook: H }[] {
  if (hooks.length === 0) return [];
  return mined.map((m, i) => ({ mined: m, hook: hooks[i % hooks.length] as H }));
}

/** Gives each mined video a random audio id (or keeps null when there are no audios). */
export function drawAudios(
  minedIds: string[],
  audioIds: string[],
  random: () => number = Math.random,
): Record<string, string | null> {
  const out: Record<string, string | null> = {};
  for (const id of minedIds) {
    out[id] =
      audioIds.length === 0
        ? null
        : (audioIds[Math.min(audioIds.length - 1, Math.floor(random() * audioIds.length))] ?? null);
  }
  return out;
}

export interface BatchSummary {
  naRevisao: number;
  paraConferir: number;
  confirmados: number;
  ganchos: number;
  videos: number;
  legendasProntas: number;
  legendasTotal: number;
  disponiveis: number;
  emRevisao: number;
}

export function summarize(state: Pick<AppState, "hooks" | "mined" | "generated">): BatchSummary {
  const naRevisao = state.mined.filter((m) => m.status === "minerando" || m.status === "pendente").length;
  const paraConferir = state.mined.filter((m) => m.status === "conferir").length;
  const confirmados = state.mined.filter((m) => m.status === "confirmado").length;
  return {
    naRevisao,
    paraConferir,
    confirmados,
    ganchos: state.hooks.length,
    videos: state.mined.length,
    legendasProntas: confirmados,
    legendasTotal: state.mined.length,
    disponiveis: state.generated.filter((g) => g.status === "pronto").length,
    emRevisao: state.generated.filter((g) => g.status === "fila" || g.status === "renderizando").length,
  };
}

/** Clamps a cut point so both the hook and the meme keep at least a short piece. */
export function clampCut(cut: number, duration: number): number {
  if (!Number.isFinite(duration) || duration <= 0) return Math.max(0.5, cut);
  const min = Math.min(0.5, duration / 4);
  const max = Math.max(min, duration - 0.5);
  return Math.min(max, Math.max(min, cut));
}

export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, "0")}`;
}

/** Only the items the user marked; unmarked items never enter a batch. */
export function selectedOnly<T extends { selected: boolean }>(items: T[]): T[] {
  return items.filter((i) => i.selected);
}

/**
 * Where the model's hook clip should be at a moment of the hook section, at normal speed:
 * a shorter clip loops, a longer one is simply cut when the hook section ends.
 */
export function hookSourceTime(elapsed: number, hookDuration: number): number {
  if (!(hookDuration > 0)) return 0;
  return elapsed % hookDuration;
}
