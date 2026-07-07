import Link from "next/link";
import { ConsoleHeader } from "@/components/ConsoleHeader";
import { LiveRunView } from "@/components/result/LiveRunView";
import { ResultConsole } from "@/components/result/ResultConsole";
import { RunProgress } from "@/components/result/RunProgress";
import { getRunRecord } from "@/lib/pipeline/store";
import { getRun } from "@/lib/seed";

export default async function RunPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ progress?: string; q?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;

  // A live run started through /api/runs takes precedence over the seed demo.
  const record = getRunRecord(id);
  if (record) {
    return (
      <>
        <ConsoleHeader>
          <Link href="/research/new" className="label hover:text-paper">
            new read
          </Link>
        </ConsoleHeader>
        <main>
          {record.run.status === "done" ? (
            <ResultConsole run={record.run} />
          ) : (
            <LiveRunView id={id} target={record.run.target.name} />
          )}
        </main>
      </>
    );
  }

  const run = getRun(id);

  if (!run) {
    return (
      <>
        <ConsoleHeader />
        <main className="mx-auto max-w-5xl px-5 py-24 text-center">
          <p className="label mb-3">no such run</p>
          <p className="font-body text-paper-dim">
            That run isn&rsquo;t on the console.{" "}
            <Link href="/" className="text-phosphor hover:underline">
              Start a new read
            </Link>
            .
          </p>
        </main>
      </>
    );
  }

  return (
    <>
      <ConsoleHeader>
        <Link href="/research/new" className="label hover:text-paper">
          new read
        </Link>
      </ConsoleHeader>
      <main>
        {sp.progress ? (
          <RunProgress target={run.target.name}>
            <ResultConsole run={run} />
          </RunProgress>
        ) : (
          <ResultConsole run={run} />
        )}
      </main>
    </>
  );
}
