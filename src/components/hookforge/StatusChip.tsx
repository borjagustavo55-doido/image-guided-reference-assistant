import { cn } from "@/lib/utils";
import type { MineStatus, RenderStatus } from "@/lib/hookforge/types";

const map: Record<MineStatus | RenderStatus, { label: string; cls: string }> = {
  pendente: { label: "Na fila", cls: "bg-muted text-muted-foreground" },
  minerando: { label: "Minerando", cls: "bg-info/15 text-info" },
  conferir: { label: "Para conferir", cls: "bg-warning/15 text-warning" },
  confirmado: { label: "Confirmado", cls: "bg-success/15 text-success" },
  erro: { label: "Erro", cls: "bg-destructive/15 text-destructive" },
  fila: { label: "Na fila", cls: "bg-muted text-muted-foreground" },
  renderizando: { label: "Renderizando", cls: "bg-primary/15 text-primary" },
  pronto: { label: "Pronto", cls: "bg-success/15 text-success" },
  cancelado: { label: "Cancelado", cls: "bg-muted text-subtle" },
};

export function StatusChip({ status, className }: { status: MineStatus | RenderStatus; className?: string }) {
  const s = map[status];
  const busy = status === "minerando" || status === "renderizando";
  return (
    <span className={cn("inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium", s.cls, className)}>
      {busy && <span className="size-1.5 animate-pulse rounded-full bg-current" />}
      {s.label}
    </span>
  );
}
