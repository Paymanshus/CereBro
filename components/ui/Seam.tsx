import { cn } from "@/lib/utils";

/** An engraved panel joint — the default divider instead of a card edge. */
export function Seam({ className }: { className?: string }) {
  return <hr className={cn("seam my-0", className)} />;
}
