import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function Panel({
  title,
  children,
  className,
  bodyClassName,
}: {
  title: string;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <section className={cn("relative flex min-h-0 flex-col pt-2.5", className)}>
      <h2 className="panel-title absolute left-3 top-0 z-10 bg-background px-1.5 leading-5">{title}</h2>
      <div className={cn("panel flex min-h-0 flex-1 flex-col p-3 pt-4", bodyClassName)}>{children}</div>
    </section>
  );
}

export function Counter({ children }: { children: ReactNode }) {
  return <span className="font-mono text-[11px] text-muted-foreground">{children}</span>;
}

export function Hint({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cn("text-[11px] leading-relaxed text-muted-foreground", className)}>{children}</p>;
}
