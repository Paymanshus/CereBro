import Link from "next/link";

/** Thin chassis bar across non-landing pages. The wordmark shrinks to a badge. */
export function ConsoleHeader({ children }: { children?: React.ReactNode }) {
  return (
    <header className="sticky top-0 z-40 border-b border-black bg-chassis/85 backdrop-blur-sm shadow-[0_1px_0_0_var(--color-seam-light)]">
      <div className="mx-auto flex h-12 max-w-5xl items-center justify-between px-5">
        <Link
          href="/"
          className="font-display text-xl font-black leading-none tracking-[-0.02em]"
        >
          <span className="text-paper">Cere</span>
          <span className="text-phosphor">Bro</span>
        </Link>
        <div className="flex items-center gap-6">
          <Link href="/history" className="label hover:text-paper">
            history
          </Link>
          {children}
        </div>
      </div>
    </header>
  );
}
