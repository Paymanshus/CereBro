import { cn } from "@/lib/utils";

/**
 * A tactile key. `primary` lights the phosphor cap; default is a dark plate key.
 * Raised by default, sinks on :active — it physically presses.
 */
export function KeyButton({
  variant = "default",
  className,
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "default" | "primary";
}) {
  return (
    <button
      className={cn(
        "group relative inline-flex select-none items-center justify-center gap-2 rounded-[var(--radius)] border border-black px-4 py-2",
        "font-mono text-[0.75rem] uppercase tracking-[0.12em]",
        "shadow-[inset_0_1px_0_0_var(--color-seam-light),0_2px_0_0_#000,0_4px_10px_-4px_#000b]",
        "transition-[transform,box-shadow] duration-75",
        "active:translate-y-[2px] active:shadow-[inset_0_2px_5px_0_#000a]",
        "disabled:cursor-not-allowed disabled:opacity-45 disabled:active:translate-y-0",
        "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-phosphor",
        variant === "primary"
          ? "bg-gradient-to-b from-phosphor to-phosphor-deep text-chassis"
          : "bg-gradient-to-b from-plate-2 to-plate text-paper hover:from-plate-2 hover:to-plate-2",
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}
