import type { FixtureMarket } from "@pint/contracts";

// Invented examples only. Keep fixtures separate from future source adapters.
export const marketFixtures: readonly FixtureMarket[] = [
  {
    id: "polymarket-demo-launch",
    source: "polymarket",
    title: "Will the demo satellite launch before July?",
    provenance: "synthetic",
    outcomes: ["Yes", "No"],
    description:
      "An invented market for exploring the data boundary. This is not a Polymarket listing.",
  },
  {
    id: "kalshi-demo-rainfall",
    source: "kalshi",
    title: "Will demo city record more than 50 mm of rain?",
    provenance: "synthetic",
    outcomes: ["Yes", "No"],
    description:
      "An invented market for exploring the data boundary. This is not a Kalshi listing.",
  },
];
