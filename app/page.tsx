import { NeuronField } from "@/components/NeuronField";
import { SearchConsole } from "@/components/SearchConsole";

// Landing: wordmark + a single search well over the neuron field. Nothing else
// until you touch the console — then recent targets + bias profiles rise in.
export default function Home() {
  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center px-6 py-20">
      <NeuronField />
      <div className="relative z-10 flex w-full justify-center">
        <SearchConsole />
      </div>
    </main>
  );
}
