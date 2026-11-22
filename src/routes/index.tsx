import { createFileRoute } from "@tanstack/react-router";
import { AudioPanel } from "@/components/hookforge/AudioPanel";
import { BatchPanel } from "@/components/hookforge/BatchPanel";
import { GeneratedPanel } from "@/components/hookforge/GeneratedPanel";
import { MediaBin } from "@/components/hookforge/MediaBin";
import { OcrPanel } from "@/components/hookforge/OcrPanel";
import { PreviewPanel } from "@/components/hookforge/PreviewPanel";
import { Timeline } from "@/components/hookforge/Timeline";
import { TopBar } from "@/components/hookforge/TopBar";
import { addHooks, addMined } from "@/lib/hookforge/store";
import type { MinedVideo } from "@/lib/hookforge/types";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "HookForge AI — Editor de ganchos para vídeos curtos" },
      {
        name: "description",
        content: "Troque o gancho dos seus reels pela pessoa modelo, revise legendas com OCR e gere vídeos em lote.",
      },
      { property: "og:title", content: "HookForge AI — Editor de ganchos para vídeos curtos" },
      {
        property: "og:description",
        content: "Troque o gancho dos seus reels pela pessoa modelo, revise legendas com OCR e gere vídeos em lote.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Studio,
});

const hookFilters = [
  { value: "all", label: "Todos", test: () => true },
  { value: "image", label: "Fotos", test: (i: { kind: string }) => i.kind === "image" },
  { value: "video", label: "Vídeos", test: (i: { kind: string }) => i.kind === "video" },
];

const minedFilters = [
  { value: "all", label: "Todos", test: () => true },
  { value: "conferir", label: "Para conferir", test: (i: object) => (i as MinedVideo).status === "conferir" },
  { value: "confirmado", label: "Confirmados", test: (i: object) => (i as MinedVideo).status === "confirmado" },
];

function Studio() {
  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground lg:h-screen lg:overflow-hidden">
      <TopBar />
      <main className="flex min-h-0 flex-1 flex-col gap-3 p-3">
        <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-[minmax(240px,0.62fr)_minmax(0,1.25fr)_minmax(0,1fr)] lg:grid-rows-[auto_minmax(0,1fr)_minmax(0,1fr)]">
          <div className="lg:row-span-3">
            <PreviewPanel />
          </div>
          <OcrPanel />
          <AudioPanel />
          <MediaBin
            bin="hooks"
            title="Fotos e vídeos dos ganchos"
            unit="ganchos"
            emptyText="Importe fotos ou vídeos para os ganchos."
            accept="image/*,video/*"
            filters={hookFilters}
            onFiles={addHooks}
          />
          <BatchPanel />
          <MediaBin
            bin="mined"
            title="Vídeos minerados"
            unit="vídeos"
            emptyText="Importe vídeos originais para identificar o gancho e o meme."
            accept="video/*"
            filters={minedFilters}
            onFiles={addMined}
          />
          <GeneratedPanel />
        </div>
        <Timeline />
      </main>
    </div>
  );
}
