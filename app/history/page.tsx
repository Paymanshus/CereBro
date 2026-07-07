import Link from "next/link";
import { ConsoleHeader } from "@/components/ConsoleHeader";
import { Seam } from "@/components/ui/Seam";
import { listRuns } from "@/lib/pipeline/store";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

const MONTHS = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");
function fmt(iso: string): string {
  const d = new Date(iso);
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;
}

export default function HistoryPage() {
  const runs = listRuns();

  return (
    <>
      <ConsoleHeader>
        <Link href="/research/new" className="label hover:text-paper">
          new read
        </Link>
      </ConsoleHeader>
      <main className="mx-auto max-w-3xl px-5 py-10">
        <p className="label mb-5">history · {runs.length} reads</p>

        {runs.length === 0 ? (
          <p className="font-body text-paper-dim">
            No reads yet.{" "}
            <Link href="/" className="text-phosphor hover:underline">
              Start one
            </Link>
            .
          </p>
        ) : (
          <ul className="flex flex-col">
            {runs.map((r, i) => {
              const done = r.status === "done";
              return (
                <li key={r.id}>
                  {i > 0 && <Seam />}
                  <Link
                    href={`/runs/${r.id}`}
                    className="group flex items-center justify-between gap-4 py-3"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-body text-paper group-hover:text-phosphor">
                        {r.target}
                      </span>
                      <span className="label mt-0.5 block text-paper-faint">
                        {fmt(r.createdAt)}
                        {!done && ` · ${r.status}`}
                      </span>
                    </span>
                    {done && typeof r.overall === "number" ? (
                      <span className="flex shrink-0 items-baseline gap-0.5">
                        <span
                          className={cn(
                            "numerals text-base",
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
                      <span
                        className={cn(
                          "label shrink-0",
                          r.status === "error" ? "text-oxide" : "text-phosphor-deep",
                        )}
                      >
                        {r.status === "error" ? "failed" : "running"}
                      </span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </main>
    </>
  );
}
