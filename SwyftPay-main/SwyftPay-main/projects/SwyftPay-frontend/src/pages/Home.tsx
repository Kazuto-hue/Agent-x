import { Hero } from "../components/Hero";
import { Features } from "../components/Features";
import { HowItWorks } from "../components/HowItWorks";
import { CodeExample } from "../components/CodeExample";
import { Stats } from "../components/Stats";
import { BlockchainStatus } from "../components/BlockchainStatus";

export function Home() {
  return (
    <main>
      <div className="mx-auto max-w-7xl px-6 pt-10">
        <BlockchainStatus />
      </div>
      <Hero />
      <Features />
      <HowItWorks />
      <CodeExample />
      <Stats />
    </main>
  );
}
