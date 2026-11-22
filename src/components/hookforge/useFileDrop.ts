import { useRef, useState, type DragEvent } from "react";

export function useFileDrop(onFiles: (files: File[]) => void) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  return {
    over,
    inputRef,
    open: () => inputRef.current?.click(),
    dropProps: {
      onDragOver: (e: DragEvent) => {
        e.preventDefault();
        setOver(true);
      },
      onDragLeave: () => setOver(false),
      onDrop: (e: DragEvent) => {
        e.preventDefault();
        setOver(false);
        const files = Array.from(e.dataTransfer.files);
        if (files.length) onFiles(files);
      },
    },
    inputProps: {
      ref: inputRef,
      type: "file" as const,
      multiple: true,
      hidden: true,
      onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
        const files = Array.from(e.target.files ?? []);
        e.target.value = "";
        if (files.length) onFiles(files);
      },
    },
  };
}
