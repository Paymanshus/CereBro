import { cn } from "@/lib/utils";

/**
 * A physical panel screwed to the chassis. Use scarcely — only when content
 * genuinely needs to sit on its own raised surface. Optional terminal-style
 * label sits in an engraved header strip.
 */
export function Plate({
  label,
  aside,
  className,
  bodyClassName,
  children,
}: {
  label?: string;
  aside?: React.ReactNode;
  className?: string;
  bodyClassName?: string;
  children: React.ReactNode;
}) {
  return (
    <section className={cn("plate", className)}>
      {label && (
        <header className="flex items-center justify-between border-b border-black px-3.5 py-2 shadow-[0_1px_0_0_var(--color-seam-light)]">
          <span className="label">{label}</span>
          {aside}
        </header>
      )}
      <div className={cn("p-3.5", bodyClassName)}>{children}</div>
    </section>
  );
}
