import { Loader2, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { cancelBatch, startBatch, useHF } from "@/lib/hookforge/store";
import { Hint, Panel } from "./Panel";
import { useShallowSummary } from "./useShallowSummary";

export function BatchPanel() {
  const batch = useHF((s) => s.batch);
  const sum = useShallowSummary();
  const current = useHF((s) => s.generated.find((g) => g.status === "renderizando"));
  const pct = batch.total ? Math.round(((batch.done + (current?.progress ?? 0)) / batch.total) * 100) : 0;
  const R = 15;
  const C = 2 * Math.PI * R;

  const headline = batch.running
    ? `Processando ${Math.min(batch.done + 1, batch.total)} de ${batch.total}…`
    : batch.startedAt
      ? batch.cancelRequested
        ? "Lote cancelado."
        : `Lote concluído · ${batch.done}/${batch.total}`
      : "Nenhum lote iniciado.";

  return (
    <Panel title="Status do lote" className="h-full">
      <div className="flex gap-3">
        <div className="relative size-10 shrink-0">
          <svg viewBox="0 0 36 36" className="size-10 -rotate-90">
            <circle cx="18" cy="18" r={R} className="fill-none stroke-muted" strokeWidth="2.5" />
            <circle
              cx="18"
              cy="18"
              r={R}
              className="fill-none stroke-primary transition-[stroke-dashoffset] duration-300"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeDasharray={C}
              strokeDashoffset={C - (C * pct) / 100}
            />
          </svg>
          <span className="absolute inset-0 flex items-center justify-center font-mono text-[10px]">
            {batch.startedAt ? `${pct}%` : "–"}
          </span>
        </div>
        <div className="min-w-0 space-y-0.5">
          <p className={cn("flex items-center gap-1.5 text-[11px]", batch.running ? "text-primary" : "text-muted-foreground")}>
            {batch.running && <Loader2 className="size-3 animate-spin" />}
            {headline}
          </p>
          <Hint>
            {sum.naRevisao} na revisão · {sum.paraConferir} para conferir · {sum.confirmados} confirmados
          </Hint>
        </div>
      </div>
      <ul className="mt-2 space-y-0.5 text-[11px] text-muted-foreground">
        <Row dot="bg-info">Arquivos · {sum.ganchos} ganchos / {sum.videos} vídeos</Row>
        <Row dot="bg-warning">
          Legendas · {sum.legendasProntas}/{sum.legendasTotal} prontas
        </Row>
        <Row dot="bg-success">
          Renderização · {sum.disponiveis} disponíveis / {sum.emRevisao} em revisão
        </Row>
      </ul>
      <div className="mt-auto grid grid-cols-[1.6fr_1fr] gap-1.5 pt-2">
        <Button variant="action" size="xs" className="tracking-wide" onClick={() => void startBatch()} disabled={batch.running}>
          {batch.running ? <Loader2 className="animate-spin" /> : <Zap />} GERAR LOTE
        </Button>
        <Button variant="panel" size="xs" onClick={cancelBatch} disabled={!batch.running}>
          Cancelar lote
        </Button>
      </div>
    </Panel>
  );
}

function Row({ dot, children }: { dot: string; children: React.ReactNode }) {
  return (
    <li className="flex items-center gap-2">
      <span className={cn("size-1.5 rounded-full", dot)} />
      {children}
    </li>
  );
}

