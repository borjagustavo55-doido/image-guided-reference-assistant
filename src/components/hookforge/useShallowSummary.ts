import { useMemo } from "react";
import { summarize } from "@/lib/hookforge/batch";
import { useHF } from "@/lib/hookforge/store";

export function useShallowSummary() {
  const hooks = useHF((s) => s.hooks);
  const mined = useHF((s) => s.mined);
  const generated = useHF((s) => s.generated);
  return useMemo(() => summarize({ hooks, mined, generated }), [hooks, mined, generated]);
}
