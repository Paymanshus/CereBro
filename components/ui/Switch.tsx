"use client";

import { cn } from "@/lib/utils";

/**
 * A physical rocker toggle for source/bias selection. Squary, not a pill —
 * a recessed channel with a raised cap that slides and lights phosphor when on.
 */
export function Switch({
  checked,
  onChange,
  label,
  disabled,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label?: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        "well relative h-[22px] w-[40px] shrink-0 rounded-[2px] p-[2px]",
        "transition-colors duration-100",
        "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-phosphor",
        checked && "bg-phosphor-glow",
        disabled && "opacity-40",
      )}
    >
      <span
        className={cn(
          "block h-full w-[16px] rounded-[1px] border border-black transition-transform duration-100",
          "shadow-[inset_0_1px_0_0_var(--color-seam-light),0_1px_2px_0_#000b]",
          checked
            ? "translate-x-[18px] bg-gradient-to-b from-phosphor to-phosphor-deep"
            : "translate-x-0 bg-gradient-to-b from-plate-2 to-plate",
        )}
      />
    </button>
  );
}
