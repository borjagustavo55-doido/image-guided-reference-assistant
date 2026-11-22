import { HelpCircle, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { useHF } from "@/lib/hookforge/store";

const steps = [
  ["Ganchos", "Importe fotos ou vídeos da pessoa modelo ou do avatar da marca."],
  ["Vídeos minerados", "Importe os vídeos originais. O app detecta onde o gancho termina e lê a legenda com OCR."],
  ["Legenda", "Selecione cada vídeo minerado, revise a legenda e clique em “Salvar e confirmar”."],
  ["Áudios", "Opcional: adicione trilhas e use “Sortear áudios”, ou mantenha o áudio original."],
  ["Gerar lote", "O início de cada vídeo é trocado pela pessoa modelo com a legenda; o restante segue intacto."],
  ["Revisar", "Selecione um vídeo gerado, ajuste o corte na linha do tempo e gere novamente se precisar."],
];

export function TopBar() {
  const empty = useHF((s) => s.hooks.length === 0 && s.mined.length === 0);
  return (
    <header className="flex items-center gap-3 border-b border-border px-4 py-2">
      <div className="flex items-center gap-2">
        <span className="flex size-6 items-center justify-center rounded-md bg-gradient-primary text-primary-foreground">
          <Sparkles className="size-3.5" />
        </span>
        <span className="text-sm font-semibold tracking-tight">
          HookForge <span className="text-primary">AI</span>
        </span>
      </div>
      <span className="hidden text-[11px] text-muted-foreground md:inline">
        {empty ? "Comece importando ganchos e vídeos para mineração." : "Revise as legendas e gere o lote quando estiver pronto."}
      </span>
      <Dialog>
        <DialogTrigger asChild>
          <Button variant="tool" size="xs" className="ml-auto">
            <HelpCircle /> Guia rápido
          </Button>
        </DialogTrigger>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Como usar o HookForge AI</DialogTitle>
            <DialogDescription>Fluxo de trabalho para criar ganchos em lote.</DialogDescription>
          </DialogHeader>
          <ol className="space-y-2.5 text-sm">
            {steps.map(([t, d], i) => (
              <li key={t} className="flex gap-3">
                <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-primary/15 font-mono text-[11px] text-primary">{i + 1}</span>
                <span>
                  <strong className="font-medium">{t}.</strong> <span className="text-muted-foreground">{d}</span>
                </span>
              </li>
            ))}
          </ol>
          <p className="text-xs text-muted-foreground">Tudo é processado no seu navegador — seus arquivos não saem do computador.</p>
        </DialogContent>
      </Dialog>
    </header>
  );
}
