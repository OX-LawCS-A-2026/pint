import type { SourceDescriptor } from "@pint/contracts";
import type { Persistence } from "../../infrastructure/persistence/service.js";
import { DomainError } from "../../shared/errors.js";
import { marketFixtures } from "./fixtures.js";

export interface DataLayerDependencies {
  persistence: Persistence;
}

export function createDataLayer(_dependencies: DataLayerDependencies) {
  // Future adapters belong behind this boundary. No provider calls, ingestion,
  // persistence writes, or normalized production-data schema are implemented.
  const sources: SourceDescriptor[] = [
    {
      id: "polymarket",
      title: "Polymarket",
      status: "placeholder",
      description: "Source adapter reserved. Showing synthetic fixtures only.",
    },
    {
      id: "kalshi",
      title: "Kalshi",
      status: "placeholder",
      description: "Source adapter reserved. Showing synthetic fixtures only.",
    },
  ];
  return {
    listSources: () => structuredClone(sources),
    listMarkets(source?: string) {
      if (source !== undefined && !sources.some((entry) => entry.id === source))
        throw new DomainError("invalid_input", "Choose Polymarket or Kalshi.");
      return structuredClone(
        marketFixtures.filter((market) => !source || market.source === source),
      );
    },
    getMarket(id: string) {
      const market = marketFixtures.find((entry) => entry.id === id);
      if (!market)
        throw new DomainError("not_found", "Fixture market not found.");
      return structuredClone(market);
    },
  };
}
export type DataLayer = ReturnType<typeof createDataLayer>;
