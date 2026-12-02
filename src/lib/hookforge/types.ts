export type MediaKind = "image" | "video" | "audio";

export interface MediaItem {
  id: string;
  name: string;
  kind: MediaKind;
  url: string;
  size: number;
  duration: number;
  width: number;
  height: number;
  thumb: string | null;
  selected: boolean;
}

/** Status of a mined (original) video while the hook and caption are being detected. */
export type MineStatus = "pendente" | "minerando" | "conferir" | "confirmado" | "erro";

export interface MinedVideo extends MediaItem {
  status: MineStatus;
  /** Second where the hook ends and the meme begins. */
  cut: number | null;
  caption: string;
  /** Where and how the original caption appeared, read from the mined video. */
  captionStyle?: CaptionStyle | null;
  audioId: string | null;
  error?: string | undefined;
}

export type RenderStatus = "fila" | "renderizando" | "pronto" | "erro" | "cancelado";

export interface GeneratedVideo {
  id: string;
  name: string;
  minedId: string;
  hookId: string;
  audioId: string | null;
  caption: string;
  cut: number;
  duration: number;
  status: RenderStatus;
  progress: number;
  url: string | null;
  mime: string | null;
  marked: boolean;
  thumb: string | null;
  error?: string | undefined;
}

export interface BatchState {
  running: boolean;
  total: number;
  done: number;
  cancelRequested: boolean;
  startedAt: number | null;
  finishedAt: number | null;
}

export interface AppState {
  hooks: MediaItem[];
  mined: MinedVideo[];
  audios: MediaItem[];
  generated: GeneratedVideo[];
  batch: BatchState;
  activeMinedId: string | null;
  activeGeneratedId: string | null;
  playhead: number;
  cutEditing: boolean;
}

/** Caption look measured from the original video, in units relative to the frame. */
export interface CaptionStyle {
  /** Vertical centre of the caption block (0 = top, 1 = bottom). */
  y: number;
  /** Text line height relative to frame height. */
  lineH: number;
  /** Text colour as CSS rgb(). */
  color: string;
}
