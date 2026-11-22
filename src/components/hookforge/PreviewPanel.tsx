import { useEffect, useRef } from "react";
import { Clapperboard, Loader2 } from "lucide-react";
import { setPlayhead, useHF } from "@/lib/hookforge/store";
import { previewBus } from "./previewBus";

export function PreviewPanel() {
  const g = useHF((s) => s.generated.find((x) => x.id === s.activeGeneratedId) ?? null);
  const ref = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    previewBus.video = ref.current;
    return () => {
      previewBus.video = null;
    };
  }, [g?.url]);

  return (
    <section className="panel relative flex h-full min-h-[320px] flex-col overflow-hidden">
      {g?.url && g.status === "pronto" ? (
        <video
          key={g.url}
          ref={ref}
          src={g.url}
          controls
          autoPlay
          playsInline
          onTimeUpdate={(e) => setPlayhead(e.currentTarget.currentTime)}
          className="size-full flex-1 bg-background object-contain"
        />
      ) : (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
          {g?.status === "renderizando" ? (
            <>
              <Loader2 className="size-6 animate-spin text-primary" />
              <p className="text-[11px] text-muted-foreground">Renderizando {g.name}… {Math.round(g.progress * 100)}%</p>
              <div className="h-1 w-40 overflow-hidden rounded-full bg-muted">
                <div className="h-full bg-primary transition-[width]" style={{ width: `${g.progress * 100}%` }} />
              </div>
            </>
          ) : (
            <>
              <Clapperboard className="size-6 text-subtle" />
              <p className="text-[11px] leading-relaxed text-muted-foreground">
                Selecione um vídeo gerado
                <br />
                para reproduzir e revisar.
              </p>
              <p className="text-[11px] text-subtle">
                {g?.status === "erro" ? `Falha: ${g.error ?? "erro desconhecido"}` : "Seus resultados aparecerão após a renderização."}
              </p>
            </>
          )}
        </div>
      )}
    </section>
  );
}
