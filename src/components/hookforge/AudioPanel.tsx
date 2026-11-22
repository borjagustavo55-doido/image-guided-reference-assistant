import { useRef, useState } from "react";
import { Music2, Pause, Play, Plus, Shuffle, Trash2, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { MAX_ITEMS, formatTime } from "@/lib/hookforge/batch";
import { addAudios, removeItems, shuffleAudios, toggleSelect, useHF, useOriginalAudio } from "@/lib/hookforge/store";
import { Counter, Hint, Panel } from "./Panel";
import { useFileDrop } from "./useFileDrop";

export function AudioPanel() {
  const audios = useHF((s) => s.audios);
  const mined = useHF((s) => s.mined);
  const drop = useFileDrop((f) => void addAudios(f));
  const [playing, setPlaying] = useState<string | null>(null);
  const player = useRef<HTMLAudioElement | null>(null);
  const assigned = mined.filter((m) => m.audioId).length;

  const toggle = (id: string, url: string) => {
    if (playing === id) {
      player.current?.pause();
      setPlaying(null);
      return;
    }
    player.current?.pause();
    const a = new Audio(url);
    a.onended = () => setPlaying(null);
    void a.play();
    player.current = a;
    setPlaying(id);
  };

  return (
    <Panel title="Áudios" className="h-full">
      <div className="mb-1.5 flex items-center gap-1">
        <Counter>
          {audios.length}/{MAX_ITEMS} áudios
          {assigned > 0 && <span className="text-success"> · {assigned} atribuídos</span>}
        </Counter>
        <div className="ml-auto flex gap-1">
          <Button variant="tool" size="iconXs" aria-label="Remover áudios" onClick={() => removeItems("audios")} disabled={!audios.length}>
            <Trash2 />
          </Button>
          <Button variant="action" size="iconXs" aria-label="Adicionar áudios" onClick={drop.open} disabled={audios.length >= MAX_ITEMS}>
            <Plus />
          </Button>
        </div>
        <input {...drop.inputProps} accept="audio/*,video/mp4" />
      </div>
      <div {...drop.dropProps} className={cn("min-h-0 flex-1 overflow-y-auto rounded-md", drop.over && "dropzone-active")}>
        {audios.length === 0 ? (
          <button type="button" onClick={drop.open} className="flex h-full min-h-10 w-full items-end">
            <Hint>Adicione MP3/MP4 ou use o áudio dos vídeos marcados.</Hint>
          </button>
        ) : (
          <ul className="space-y-1">
            {audios.map((a) => (
              <li key={a.id} className={cn("animate-pop flex items-center gap-2 rounded-md border border-border bg-panel-inset px-2 py-1", a.selected && "border-primary/60")}>
                <button type="button" onClick={() => toggle(a.id, a.url)} className="text-success" aria-label={playing === a.id ? "Pausar" : "Ouvir"}>
                  {playing === a.id ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
                </button>
                <button type="button" onClick={() => toggleSelect("audios", a.id)} className="flex min-w-0 flex-1 items-center gap-1.5 text-left">
                  <Music2 className="size-3 shrink-0 text-muted-foreground" />
                  <span className="truncate text-[11px]">{a.name}</span>
                </button>
                <span className="font-mono text-[10px] text-muted-foreground">{formatTime(a.duration)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="mt-2 grid grid-cols-2 gap-1.5">
        <Button variant="panel" size="xs" onClick={shuffleAudios} disabled={!audios.length || !mined.length}>
          <Shuffle /> Sortear áudios
        </Button>
        <Button variant="panel" size="xs" onClick={useOriginalAudio} disabled={!assigned}>
          <Undo2 /> Áudio original
        </Button>
      </div>
    </Panel>
  );
}
