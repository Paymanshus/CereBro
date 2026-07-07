"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { KeyButton } from "@/components/ui/KeyButton";
import { Seam } from "@/components/ui/Seam";
import { cn } from "@/lib/utils";

const PROFILES = ["general", "llm scouting", "hardware bench", "fav sites"];

interface Recent {
  id: string;
  target: string;
  status: string;
  overall?: number;
}

export function SearchConsole() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [profile, setProfile] = useState("general");
  const [recents, setRecents] = useState<Recent[]>([]);
  const wrap = useRef<HTMLDivElement>(null);

  // Dismiss the disclosure on Escape or a click outside the console.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const onDown = (e: PointerEvent) => {
      if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [open]);

  // Pull real recents the first time the drawer opens.
  useEffect(() => {
    if (!open || recents.length) return;
    fetch("/api/runs")
      .then((r) => (r.ok ? r.json() : []))
      .then((rows: Recent[]) => setRecents(rows.slice(0, 3)))
      .catch(() => {});
  }, [open, recents.length]);

  const go = () => {
    const target = q.trim();
    if (!target) return;
    router.push(
      `/research/new?q=${encodeURIComponent(target)}&profile=${encodeURIComponent(profile)}`,
    );
  };

  const hasText = q.trim().length > 0;

  return (
    <div ref={wrap} className="w-full max-w-xl">
      {/* The wordmark is the console's own readout */}
      <h1 className="select-none text-center font-display font-black leading-[0.84] tracking-[-0.03em] text-[clamp(4.5rem,16vw,9.5rem)] [text-shadow:0_1px_0_#0006,0_-1px_0_#ffffff10]">
        <span className="text-paper">Cere</span>
        <span className="text-phosphor [text-shadow:0_0_18px_var(--color-phosphor-glow)]">
          Bro
        </span>
      </h1>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          go();
        }}
        className="mt-8"
      >
        <div className="well flex items-center gap-3 px-4 py-3">
          <span className="numerals text-phosphor-deep" aria-hidden>
            &gt;
          </span>
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onFocus={() => setOpen(true)}
            placeholder="name a thing to read the world on"
            aria-label="Research target"
            className="w-full bg-transparent font-mono text-[0.95rem] text-paper caret-phosphor outline-none placeholder:text-paper-faint"
          />
        </div>

        {/* Set-up key: slides up on typing, down when cleared. Not "launch" —
            the next screen is setup, not the read itself. */}
        <div
          className={cn(
            "mt-3 flex justify-end transition-[opacity,transform] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]",
            hasText
              ? "translate-y-0 opacity-100"
              : "pointer-events-none -translate-y-1 opacity-0",
          )}
        >
          <KeyButton type="submit" variant="primary" tabIndex={hasText ? 0 : -1}>
            set up <span aria-hidden>→</span>
          </KeyButton>
        </div>
      </form>

      {open && (
        <div className="rise mt-5">
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-[1.1fr_1fr]">
            <section>
              <p className="label mb-2.5">recent</p>
              {recents.length === 0 ? (
                <p className="font-body text-sm text-paper-faint">
                  nothing read yet
                </p>
              ) : (
                <ul className="flex flex-col">
                  {recents.map((r, i) => (
                    <li key={r.id}>
                      {i > 0 && <Seam />}
                      <button
                        type="button"
                        onClick={() => router.push(`/runs/${r.id}`)}
                        className="group flex w-full items-center justify-between gap-3 py-2 text-left"
                      >
                        <span className="min-w-0 truncate font-body text-sm text-paper group-hover:text-phosphor">
                          {r.target}
                        </span>
                        {r.status === "done" && typeof r.overall === "number" ? (
                          <span className="flex shrink-0 items-baseline gap-0.5">
                            <span
                              className={cn(
                                "numerals text-sm",
                                r.overall >= 5 ? "text-phosphor" : "text-oxide",
                              )}
                            >
                              {r.overall.toFixed(1)}
                            </span>
                            <span className="numerals text-[0.625rem] text-paper-faint">
                              /10
                            </span>
                          </span>
                        ) : (
                          <span className="label shrink-0 text-paper-faint">
                            {r.status === "error" ? "failed" : "running"}
                          </span>
                        )}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <button
                type="button"
                onClick={() => router.push("/history")}
                className="label mt-3 block hover:text-paper"
              >
                view full history →
              </button>
            </section>

            <section>
              <p className="label mb-2.5">bias profile</p>
              <div className="flex flex-col gap-1.5">
                {PROFILES.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setProfile(p)}
                    aria-pressed={profile === p}
                    className={cn(
                      "flex items-center gap-2.5 border border-black px-3 py-2 text-left font-mono text-[0.7rem] uppercase tracking-[0.1em]",
                      "shadow-[inset_0_1px_0_0_var(--color-seam-light)] transition-colors",
                      profile === p
                        ? "bg-plate-2 text-phosphor"
                        : "bg-gradient-to-b from-plate-2/40 to-plate/40 text-paper-dim hover:text-paper",
                    )}
                  >
                    <span
                      className={cn(
                        "h-1.5 w-1.5 rotate-45 border border-black",
                        profile === p ? "bg-phosphor" : "bg-well",
                      )}
                    />
                    {p}
                  </button>
                ))}
              </div>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
