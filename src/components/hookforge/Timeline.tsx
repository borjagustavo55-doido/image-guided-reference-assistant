import { useRef } from "react";
import { Download, Loader2, Scissors, ScanSearch, Video } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { cn } from "@/lib/utils";
import { formatTime } from "@/lib/hookforge/batch";
import { redetectCut, renderSelected, setCutEditing, setGeneratedAudio, setGeneratedCut, useHF } from "@/lib/hookforge/store";
import { downloadGenerated } from "./GeneratedPanel";
import { previewBus } from "./previewBus";

export function Timeline() {
  const g = useHF((s) => s.generated.find((x) => x.id === s.activeGeneratedId) ?? null);
  const mined = useHF((s) => (g ? s.mined.find((m) => m.id === g.minedId) : undefined));
  const hook = useHF((s) => (g ? s.hooks.find((h) => h.id === g.hookId) : undefined));
  const audios = useHF((s) => s.audios);
  const playhead = useHF((s) => s.playhead);
  const editing = useHF((s) => s.cutEditing);
  const running = useHF((s) => s.batch.running);
  const trackRef = useRef<HTMLDivElement>(null);

  const total = g ? Math.max(0.1, g.duration || mined?.duration || 1) : 1;
  const cutPct = g ? (g.cut / total) * 100 : 0;
  const caption = mined?.caption ?? g?.caption ?? "";
  const audioName = g?.audioId ? (audios.find((a) => a.id === g.audioId)?.name ?? "Áudio removido") : "Áudio original";

  const seekFromEvent = (clientX: number) => {
    if (!g || !trackRef.current) return;
    const r = trackRef.current.getBoundingClientRect();
    const t = Math.max(0, Math.min(1, (clientX - r.left) / r.width)) * total;
    if (editing) setGeneratedCut(g.id, t);
    else if (previewBus.video) previewBus.video.currentTime = t;
  };

  return (
    <section className="panel flex flex-col gap-1.5 p-2.5">
      <div className="flex items-center gap-3 px-1">
        <h2 className="panel-title">Ajuste de corte</h2>
        <span className="truncate text-[11px] text-muted-foreground">{g ? g.name : "Nenhum selecionado"}</span>
        {g && (
          <span className="ml-auto font-mono text-[10px] text-muted-foreground">
            corte {g.cut.toFixed(1)}s · {formatTime(playhead)} / {formatTime(total)}
          </span>
        )}
      </div>

      {/* ruler */}
      <div className="relative h-4 border-b border-border">
        {g &&
          Array.from({ length: Math.floor(total) + 1 }).map((_, i) => (
            <span key={i} className="absolute bottom-0 h-1.5 border-l border-subtle/50 pl-0.5 font-mono text-[8px] leading-none text-subtle" style={{ left: `${(i / total) * 100}%` }}>
              {i % 5 === 0 ? `${i}s` : ""}
            </span>
          ))}
      </div>

      <div
        ref={trackRef}
        onPointerDown={(e) => seekFromEvent(e.clientX)}
        className={cn("relative space-y-1", g && (editing ? "cursor-col-resize" : "cursor-pointer"))}
      >
        {/* video track */}
        <div className="relative flex h-9 overflow-hidden rounded bg-track">
          {g ? (
            <>
              <div className="flex items-center gap-1 overflow-hidden border-r border-background bg-primary/30 px-2 text-[10px] text-foreground" style={{ width: `${cutPct}%` }}>
                <span className="truncate">Gancho · {hook?.name ?? "modelo"}</span>
              </div>
              <div className="flex flex-1 items-center overflow-hidden bg-info/15 px-2 text-[10px] text-foreground/80">
                <span className="truncate">Meme original · {mined?.name}</span>
              </div>
            </>
          ) : (
            <span className="m-auto text-[11px] text-muted-foreground">Selecione um vídeo gerado para editar</span>
          )}
        </div>
        {/* caption track */}
        <div className="relative flex h-6 items-center overflow-hidden rounded bg-track-caption/60">
          {g && caption ? (
            <div className="h-full truncate rounded bg-track-caption px-2 text-[10px] leading-6" style={{ width: `${cutPct}%` }}>
              {caption.replace(/\n/g, " ")}
            </div>
          ) : (
            <span className="m-auto text-[11px] text-foreground/70">A legenda aparecerá nesta faixa</span>
          )}
        </div>
        {/* audio track */}
        <div className="flex h-6 items-center gap-2 rounded bg-track-audio/70 px-2">
          <span className="truncate text-[10px] text-foreground/80">{g ? `♪ ${audioName}` : "Áudio · selecione no painel Áudios"}</span>
          {g && (
            <div onPointerDown={(e) => e.stopPropagation()} className="ml-auto">
              <Select value={g.audioId ?? "original"} onValueChange={(v) => setGeneratedAudio(g.id, v === "original" ? null : v)}>
                <SelectTrigger className="h-5 w-40 border-border/60 bg-background/40 px-2 text-[10px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="original" className="text-xs">
                    Áudio original
                  </SelectItem>
                  {audios.map((a) => (
                    <SelectItem key={a.id} value={a.id} className="text-xs">
                      {a.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
        </div>

        {g && (
          <>
            <div className={cn("pointer-events-none absolute -top-1 bottom-0 w-0.5 bg-primary", editing && "w-1 glow-primary")} style={{ left: `calc(${cutPct}% - 1px)` }}>
              <Scissors className="absolute -top-3 -left-1.5 size-3 text-primary" />
            </div>
            <div className="pointer-events-none absolute -top-1 bottom-0 w-px bg-foreground" style={{ left: `${(playhead / total) * 100}%` }} />
          </>
        )}
      </div>

      {g && editing && (
        <div className="flex items-center gap-3 px-1 py-1">
          <span className="text-[10px] text-muted-foreground">Fim do gancho</span>
          <Slider value={[g.cut]} min={0.3} max={Math.max(0.5, total - 0.3)} step={0.1} onValueChange={([v]) => v != null && setGeneratedCut(g.id, v)} className="flex-1" />
          <span className="w-10 text-right font-mono text-[10px]">{g.cut.toFixed(1)}s</span>
        </div>
      )}

      <div className="grid grid-cols-4 gap-1.5">
        <Button variant="panel" size="xs" disabled={!g || running} onClick={() => g && void redetectCut(g.id)}>
          <ScanSearch /> Detectar corte
        </Button>
        <Button variant={editing ? "secondary" : "panel"} size="xs" disabled={!g} onClick={() => setCutEditing(!editing)} className={cn(editing && "ring-1 ring-primary")}>
          <Scissors /> {editing ? "Concluir ajuste" : "Ajustar corte"}
        </Button>
        <Button variant="action" size="xs" disabled={!g || running} onClick={() => void renderSelected()}>
          {g?.status === "renderizando" ? <Loader2 className="animate-spin" /> : <Video />} Gerar selecionado
        </Button>
        <Button variant="panel" size="xs" disabled={!g?.url} onClick={() => g && downloadGenerated(g)}>
          <Download /> Baixar vídeo
        </Button>
      </div>
      <p className="px-1 text-[10px] text-subtle">
        {g ? "Ajuste o corte, troque o áudio e clique em “Gerar selecionado” para renderizar novamente." : "Selecione um vídeo e uma faixa para gerar um MP4."}
      </p>
    </section>
  );
}
