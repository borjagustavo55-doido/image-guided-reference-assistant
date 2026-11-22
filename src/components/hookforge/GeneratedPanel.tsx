import { Check, Download, ListChecks, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { formatTime } from "@/lib/hookforge/batch";
import { markAllGenerated, removeGenerated, setActiveGenerated, toggleMarked, useHF } from "@/lib/hookforge/store";
import type { GeneratedVideo } from "@/lib/hookforge/types";
import { Counter, Hint, Panel } from "./Panel";
import { StatusChip } from "./StatusChip";

export function downloadGenerated(g: GeneratedVideo) {
  if (!g.url) return;
  const a = document.createElement("a");
  a.href = g.url;
  a.download = `${g.name}.${g.mime?.includes("mp4") ? "mp4" : "webm"}`;
  a.click();
}

export function GeneratedPanel() {
  const generated = useHF((s) => s.generated);
  const activeId = useHF((s) => s.activeGeneratedId);
  const marked = generated.filter((g) => g.marked);

  return (
    <Panel title="Vídeos gerados" className="h-full">
      <div className="mb-2 flex items-center gap-1">
        <Counter>
          {generated.length} vídeos · {marked.length} marcados
        </Counter>
        <div className="ml-auto flex gap-1">
          <Button variant="tool" size="iconXs" aria-label="Marcar todos" onClick={markAllGenerated} disabled={!generated.length}>
            <ListChecks />
          </Button>
          <Button
            variant="tool"
            size="iconXs"
            aria-label="Baixar marcados"
            disabled={!marked.some((g) => g.url)}
            onClick={() => marked.forEach((g, i) => window.setTimeout(() => downloadGenerated(g), i * 300))}
          >
            <Download />
          </Button>
          <Button variant="tool" size="iconXs" aria-label="Remover" onClick={removeGenerated} disabled={!generated.length}>
            <Trash2 />
          </Button>
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {generated.length === 0 ? (
          <div className="flex h-full min-h-24 items-center justify-center text-center">
            <Hint>Os vídeos gerados aparecerão aqui para revisão.</Hint>
          </div>
        ) : (
          <ul className="space-y-1">
            {generated.map((g) => (
              <li key={g.id}>
                <button
                  type="button"
                  onClick={() => setActiveGenerated(g.id)}
                  className={cn(
                    "animate-pop relative flex w-full items-center gap-2 overflow-hidden rounded-md border border-border bg-panel-inset p-1 text-left transition-colors hover:border-foreground/30",
                    g.id === activeId && "border-primary ring-1 ring-primary",
                  )}
                >
                  <span
                    role="checkbox"
                    aria-checked={g.marked}
                    aria-label={`Marcar ${g.name}`}
                    tabIndex={0}
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleMarked(g.id);
                    }}
                    onKeyDown={(e) => e.key === " " && (e.preventDefault(), toggleMarked(g.id))}
                    className={cn("flex size-4 shrink-0 items-center justify-center rounded-sm border border-foreground/40", g.marked && "border-primary bg-primary text-primary-foreground")}
                  >
                    {g.marked && <Check className="size-3" />}
                  </span>
                  <div className="h-10 w-7 shrink-0 overflow-hidden rounded bg-muted">
                    {g.thumb && <img src={g.thumb} alt="" className="size-full object-cover" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[11px]">{g.name}</p>
                    <div className="mt-0.5 flex items-center gap-1.5">
                      <StatusChip status={g.status} />
                      <span className="font-mono text-[10px] text-muted-foreground">
                        {g.status === "renderizando" ? `${Math.round(g.progress * 100)}%` : formatTime(g.duration)}
                      </span>
                    </div>
                  </div>
                  {g.status === "renderizando" && (
                    <span className="absolute inset-x-0 bottom-0 h-0.5 bg-muted">
                      <span className="block h-full bg-primary transition-[width]" style={{ width: `${g.progress * 100}%` }} />
                    </span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Panel>
  );
}
