import { cn } from "@/lib/utils";

/**
 * An etched meter channel — a recessed well that fills with phosphor (pro) or
 * oxide (con). The fill encodes weight, so a heavily-sourced claim reads loud.
 */
export function MeterChannel({
  ratio,
  tone = "phosphor",
  className,
}: {
  ratio: number;
  tone?: "phosphor" | "oxide";
  className?: string;
}) {
  const pct = Math.max(0, Math.min(1, ratio)) * 100;
  const fill =
    tone === "phosphor"
      ? "linear-gradient(180deg, var(--color-phosphor), var(--color-phosphor-deep))"
      : "linear-gradient(180deg, var(--color-oxide), var(--color-oxide-deep))";
  return (
    <div className={cn("well h-[10px] w-full overflow-hidden p-0", className)}>
      <div
        className="h-full"
        style={{
          width: `${pct}%`,
          background: fill,
          boxShadow: "inset 0 1px 0 0 var(--color-seam-light)",
        }}
      />
    </div>
  );
}
