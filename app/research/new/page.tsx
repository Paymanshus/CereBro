import Link from "next/link";
import { ConsoleHeader } from "@/components/ConsoleHeader";
import { NewResearchConsole } from "@/components/research/NewResearchConsole";

export default async function NewResearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; profile?: string }>;
}) {
  const sp = await searchParams;
  return (
    <>
      <ConsoleHeader>
        <Link href="/" className="label hover:text-paper">
          home
        </Link>
      </ConsoleHeader>
      <main>
        <NewResearchConsole q={sp.q} profile={sp.profile} />
      </main>
    </>
  );
}
