import { useState } from "react";
import { Check, ChevronDown, Film, ImageIcon, LayoutGrid, List, ListChecks, Loader2, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { MAX_ITEMS, formatTime } from "@/lib/hookforge/batch";
import { removeItems, selectAll, setActiveMined, toggleSelect, useHF } from "@/lib/hookforge/store";
import type { MediaItem, MinedVideo } from "@/lib/hookforge/types";
import { Counter, Hint, Panel } from "./Panel";
import { StatusChip } from "./StatusChip";
import { useFileDrop } from "./useFileDrop";

type Filter = { value: string; label: string; test: (i: MediaItem | MinedVideo) => boolean };

export function MediaBin({
  bin,
  title,
  unit,
  emptyText,
  accept,
  filters,
  onFiles,
}: {
  bin: "hooks" | "mined";
  title: string;
  unit: string;
  emptyText: string;
  accept: string;
  filters: Filter[];
  onFiles: (files: File[]) => Promise<void>;
}) {
  const items = useHF((s) => s[bin] as (MediaItem | MinedVideo)[]);
  const activeMinedId = useHF((s) => s.activeMinedId);
  const [filter, setFilter] = useState(filters[0]?.value ?? "all");
  const [view, setView] = useState<"grid" | "list">("grid");
  const [busy, setBusy] = useState(false);
  const handleFiles = async (files: File[]) => {
    setBusy(true);
    try {
      await onFiles(files);
    } finally {
      setBusy(false);
    }
  };
  const drop = useFileDrop((f) => void handleFiles(f));
  const active = filters.find((f) => f.value === filter) ?? filters[0];
  const visible = active ? items.filter(active.test) : items;
  const selectedCount = items.filter((i) => i.selected).length;

  return (
    <Panel title={title} className="h-full">
      <div className="mb-2 flex items-center gap-1.5">
        <Counter>
          {items.length}/{MAX_ITEMS} {unit}
          {selectedCount > 0 && <span className="text-primary"> · {selectedCount} sel.</span>}
        </Counter>
        <div className="ml-auto flex items-center gap-1">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="tool" size="xs" className="gap-1">
                {active?.label ?? "Todos"} <ChevronDown className="size-3" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuRadioGroup value={filter} onValueChange={setFilter}>
                {filters.map((f) => (
                  <DropdownMenuRadioItem key={f.value} value={f.value} className="text-xs">
                    {f.label}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>
          <ToolButton label="Selecionar todos" onClick={() => selectAll(bin)}>
            <ListChecks />
          </ToolButton>
          <ToolButton label={view === "grid" ? "Ver em lista" : "Ver em grade"} onClick={() => setView(view === "grid" ? "list" : "grid")}>
            {view === "grid" ? <List /> : <LayoutGrid />}
          </ToolButton>
          <ToolButton label={selectedCount ? "Remover selecionados" : "Remover todos"} onClick={() => removeItems(bin)} disabled={!items.length}>
            <Trash2 />
          </ToolButton>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="action" size="iconXs" onClick={drop.open} aria-label={`Importar ${unit}`} disabled={items.length >= MAX_ITEMS}>
                {busy ? <Loader2 className="animate-spin" /> : <Plus />}
              </Button>
            </TooltipTrigger>
            <TooltipContent>Importar {unit}</TooltipContent>
          </Tooltip>
        </div>
        <input {...drop.inputProps} accept={accept} />
      </div>

      <div
        {...drop.dropProps}
        className={cn("relative min-h-0 flex-1 overflow-y-auto rounded-md transition-colors", drop.over && "dropzone-active")}
      >
        {items.length === 0 ? (
          <button type="button" onClick={drop.open} className="flex h-full min-h-24 w-full flex-col items-center justify-center gap-2 text-center">
            <Hint>{busy ? "Importando arquivos…" : emptyText}</Hint>
            <span className="text-[10px] text-subtle">Arraste e solte ou clique para escolher</span>
          </button>
        ) : (
          <div className={cn(view === "grid" ? "grid grid-cols-[repeat(auto-fill,minmax(84px,1fr))] gap-2" : "flex flex-col gap-1")}>
            {visible.map((item) => (
              <BinItem
                key={item.id}
                item={item}
                view={view}
                active={bin === "mined" && item.id === activeMinedId}
                onSelect={() => toggleSelect(bin, item.id)}
                onOpen={bin === "mined" ? () => setActiveMined(item.id) : () => toggleSelect(bin, item.id)}
              />
            ))}
            {busy && <div className="animate-shimmer aspect-[9/14] rounded-md border border-border bg-panel-inset" />}
          </div>
        )}
      </div>
    </Panel>
  );
}

function ToolButton({ label, children, onClick, disabled }: { label: string; children: React.ReactNode; onClick: () => void; disabled?: boolean }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button variant="tool" size="iconXs" onClick={onClick} aria-label={label} disabled={disabled}>
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

function BinItem({ item, view, active, onSelect, onOpen }: { item: MediaItem | MinedVideo; view: "grid" | "list"; active: boolean; onSelect: () => void; onOpen: () => void }) {
  const mined = "status" in item ? item : null;
  const Icon = item.kind === "image" ? ImageIcon : Film;
  const check = (
    <span
      role="checkbox"
      aria-checked={item.selected}
      aria-label={`Selecionar ${item.name}`}
      tabIndex={0}
      onClick={(e) => {
        e.stopPropagation();
        onSelect();
      }}
      onKeyDown={(e) => e.key === " " && (e.preventDefault(), onSelect())}
      className={cn(
        "flex size-4 items-center justify-center rounded-sm border border-foreground/40 bg-background/70 backdrop-blur",
        item.selected && "border-primary bg-primary text-primary-foreground",
      )}
    >
      {item.selected && <Check className="size-3" />}
    </span>
  );

  if (view === "list") {
    return (
      <button type="button" onClick={onOpen} className={cn("animate-pop flex items-center gap-2 rounded-md border border-transparent px-1.5 py-1 text-left hover:bg-accent", active && "border-primary/60 bg-accent")}>
        {check}
        <Icon className="size-3.5 shrink-0 text-muted-foreground" />
        <span className="min-w-0 flex-1 truncate text-[11px]">{item.name}</span>
        {mined?.cut != null && <span className="font-mono text-[10px] text-muted-foreground">✂ {mined.cut.toFixed(1)}s</span>}
        {mined && <StatusChip status={mined.status} />}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={onOpen}
      title={item.name}
      className={cn(
        "animate-pop group relative aspect-[9/14] overflow-hidden rounded-md border border-border bg-panel-inset text-left transition-all hover:border-foreground/30",
        active && "border-primary ring-1 ring-primary",
        item.selected && "border-primary/70",
      )}
    >
      {item.thumb ? <img src={item.thumb} alt={item.name} className="absolute inset-0 size-full object-cover" /> : <div className="checker absolute inset-0" />}
      <div className="absolute inset-x-0 top-0 flex items-start justify-between p-1">
        {check}
        <span className="rounded bg-background/75 px-1 font-mono text-[9px] text-foreground/80 backdrop-blur">
          {item.kind === "image" ? "FOTO" : formatTime(item.duration)}
        </span>
      </div>
      <div className="absolute inset-x-0 bottom-0 space-y-0.5 bg-gradient-to-t from-background/95 to-transparent p-1 pt-4">
        {mined && <StatusChip status={mined.status} />}
        {mined?.cut != null && <div className="font-mono text-[9px] text-foreground/80">gancho 0–{mined.cut.toFixed(1)}s</div>}
        {!mined && <div className="truncate text-[9px] text-foreground/80">{item.name}</div>}
      </div>
      {mined?.status === "minerando" && <div className="animate-shimmer absolute inset-x-0 bottom-0 h-0.5" />}
    </button>
  );
}
