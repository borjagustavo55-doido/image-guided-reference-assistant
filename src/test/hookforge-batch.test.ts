import { describe, expect, it } from "vitest";
import { acceptedCount, clampCut, drawAudios, isReadyForBatch, pairJobs, summarize } from "@/lib/hookforge/batch";
import type { GeneratedVideo, MediaItem, MinedVideo } from "@/lib/hookforge/types";

describe("limite de 10 arquivos por painel", () => {
  it("aceita só o que cabe até 10", () => {
    expect(acceptedCount(8, 5)).toBe(2);
    expect(acceptedCount(10, 3)).toBe(0);
    expect(acceptedCount(0, 4)).toBe(4);
  });
});

describe("pareamento de ganchos no lote", () => {
  it("cicla os ganchos entre os vídeos minerados", () => {
    const pairs = pairJobs([{ id: "m1" }, { id: "m2" }, { id: "m3" }], [{ id: "h1" }, { id: "h2" }]);
    expect(pairs.map((p) => p.hook.id)).toEqual(["h1", "h2", "h1"]);
  });
  it("não gera nada sem ganchos", () => {
    expect(pairJobs([{ id: "m1" }], [])).toEqual([]);
  });
  it("só entra no lote depois da mineração", () => {
    expect(isReadyForBatch({ status: "minerando" })).toBe(false);
    expect(isReadyForBatch({ status: "conferir" })).toBe(true);
    expect(isReadyForBatch({ status: "confirmado" })).toBe(true);
  });
});

describe("sortear áudios", () => {
  it("atribui um áudio existente a cada vídeo", () => {
    const map = drawAudios(["m1", "m2"], ["a1", "a2"], () => 0.99);
    expect(map).toEqual({ m1: "a2", m2: "a2" });
  });
  it("mantém o áudio original quando não há áudios", () => {
    expect(drawAudios(["m1"], [])).toEqual({ m1: null });
  });
});

describe("corte do gancho", () => {
  it("mantém o corte dentro do vídeo", () => {
    expect(clampCut(20, 10)).toBe(9.5);
    expect(clampCut(0, 10)).toBe(0.5);
    expect(clampCut(3, 10)).toBe(3);
  });
});

describe("status do lote", () => {
  it("conta revisão, conferência, confirmados e renderização", () => {
    const m = (status: MinedVideo["status"]) => ({ status }) as MinedVideo;
    const g = (status: GeneratedVideo["status"]) => ({ status }) as GeneratedVideo;
    const s = summarize({
      hooks: [{} as MediaItem, {} as MediaItem],
      mined: [m("minerando"), m("conferir"), m("confirmado"), m("confirmado")],
      generated: [g("pronto"), g("renderizando"), g("fila")],
    });
    expect(s).toMatchObject({ naRevisao: 1, paraConferir: 1, confirmados: 2, ganchos: 2, videos: 4, legendasProntas: 2, legendasTotal: 4, disponiveis: 1, emRevisao: 2 });
  });
});

import { selectedOnly as pickSel, pairJobs as pj } from "@/lib/hookforge/batch";
describe("seleção rigorosa", () => {
  it("2 ganchos + 3 vídeos selecionados geram só 3 vídeos com esses itens", () => {
    const hooks = ["h1", "h2", "h3", "h4"].map((id, i) => ({ id, selected: i < 2 }));
    const mined = ["m1", "m2", "m3", "m4", "m5"].map((id, i) => ({ id, selected: i < 3 }));
    const jobs = pj(pickSel(mined), pickSel(hooks));
    expect(jobs.map((j) => j.mined.id)).toEqual(["m1", "m2", "m3"]);
    expect(new Set(jobs.map((j) => j.hook.id))).toEqual(new Set(["h1", "h2"]));
  });
  it("nada selecionado gera nada", () => {
    expect(pickSel([{ id: "a", selected: false }])).toEqual([]);
  });
});

import { hookSourceTime } from "@/lib/hookforge/batch";
describe("duração do gancho", () => {
  it("gancho mais curto repete em loop sem mudar a velocidade", () => {
    expect(hookSourceTime(2.5, 2)).toBeCloseTo(0.5);
    expect(hookSourceTime(5, 2)).toBeCloseTo(1);
  });
  it("gancho mais longo só é cortado no tempo do original", () => {
    expect(hookSourceTime(3, 10)).toBe(3);
  });
});
