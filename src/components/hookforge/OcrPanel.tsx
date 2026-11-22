import { Copy, Eraser, MoreHorizontal, RefreshCw, ScanText, SlidersHorizontal, Wand2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Textarea } from "@/components/ui/textarea";
import { applyCaptionToAll, confirmCaption, mineVideo, rerunOcr, setCaption, useHF } from "@/lib/hookforge/store";
import { Hint, Panel } from "./Panel";
import { StatusChip } from "./StatusChip";

export function OcrPanel() {
  const active = useHF((s) => s.mined.find((m) => m.id === s.activeMinedId) ?? null);
  const busy = active?.status === "minerando" || active?.status === "pendente";

  return (
    <Panel title="Legenda detectada (OCR)" className="h-full">
      <div className="mb-2 flex items-center gap-2">
        <Hint className="truncate">{active ? active.name : "Selecione um vídeo minerado para revisar a legenda."}</Hint>
        {active && <StatusChip status={active.status} className="ml-auto shrink-0" />}
      </div>
      <div className="relative">
        <Textarea
          value={active?.caption ?? ""}
          onChange={(e) => active && setCaption(active.id, e.target.value)}
          disabled={!active || busy}
          placeholder={busy ? "Lendo a legenda do gancho…" : "A legenda do gancho aparecerá aqui. Revise antes de confirmar."}
          className="min-h-[64px] resize-none border-border bg-panel-inset text-xs leading-relaxed placeholder:text-subtle"
        />
        {busy && <div className="animate-shimmer pointer-events-none absolute inset-x-0 bottom-0 h-0.5 rounded-b-md" />}
      </div>
      <div className="mt-2 flex items-center gap-1.5">
        <Popover>
          <PopoverTrigger asChild>
            <Button variant="tool" size="xs" disabled={!active}>
              <SlidersHorizontal /> Avançado
            </Button>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-64 space-y-3 text-xs">
            <p className="font-semibold">Detalhes da mineração</p>
            <dl className="grid grid-cols-2 gap-y-1 text-muted-foreground">
              <dt>Fim do gancho</dt>
              <dd className="text-right font-mono text-foreground">{active?.cut != null ? `${active.cut.toFixed(1)}s` : "—"}</dd>
              <dt>Duração</dt>
              <dd className="text-right font-mono text-foreground">{active ? `${active.duration.toFixed(1)}s` : "—"}</dd>
              <dt>Resolução</dt>
              <dd className="text-right font-mono text-foreground">{active ? `${active.width}×${active.height}` : "—"}</dd>
              <dt>Idioma do OCR</dt>
              <dd className="text-right text-foreground">Português</dd>
            </dl>
            <Button variant="panel" size="xs" className="w-full" disabled={!active || busy} onClick={() => active && void mineVideo(active.id)}>
              <Wand2 /> Minerar novamente (corte + OCR)
            </Button>
          </PopoverContent>
        </Popover>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="tool" size="xs" disabled={!active}>
              Mais <MoreHorizontal />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="text-xs">
            <DropdownMenuItem disabled={busy} onClick={() => active && void rerunOcr(active.id)}>
              <RefreshCw /> Ler legenda novamente
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => {
                if (!active) return;
                void navigator.clipboard.writeText(active.caption);
                toast.success("Legenda copiada.");
              }}
            >
              <Copy /> Copiar legenda
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => active && applyCaptionToAll(active.id)}>
              <ScanText /> Aplicar a todos os vídeos
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => active && setCaption(active.id, "")}>
              <Eraser /> Limpar legenda
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <Button variant="action" size="xs" className="ml-auto" disabled={!active || busy} onClick={() => active && confirmCaption(active.id)}>
          Salvar e confirmar
        </Button>
      </div>
    </Panel>
  );
}
