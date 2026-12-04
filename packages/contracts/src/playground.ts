/** Playground contracts, not a final market-ingestion or legal-evaluation schema. */
export type SourceId = "polymarket" | "kalshi";
export interface SourceDescriptor {
  id: SourceId;
  title: string;
  status: "placeholder";
  description: string;
}
export interface FixtureMarket {
  id: string;
  source: SourceId;
  title: string;
  provenance: "synthetic";
  outcomes: string[];
  description: string;
}
export interface LegalModuleDescriptor {
  id: string;
  title: string;
  description: string;
  status: "placeholder";
}
export type MockCapabilityId =
  "public-information-search" | "participant-profile" | "activity-summary";
export type CapabilityId = MockCapabilityId | "storage-examples";
export interface MockCapabilityDescriptor {
  id: MockCapabilityId;
  title: string;
  description: string;
  status: "mock";
  input: {
    field: "query" | "participantId" | "marketId";
    label: string;
    example: string;
  };
}
export interface StorageExamplesCapabilityDescriptor {
  id: "storage-examples";
  title: string;
  description: string;
  status: "persistence";
}
export type CapabilityDescriptor =
  MockCapabilityDescriptor | StorageExamplesCapabilityDescriptor;
export interface CapabilityInputs {
  "public-information-search": { query: string };
  "participant-profile": { participantId: string };
  "activity-summary": { marketId: string };
}
export interface CapabilityOutputs {
  "public-information-search": {
    query: string;
    results: { title: string; publishedAt: string; excerpt: string }[];
  };
  "participant-profile": {
    participantId: string;
    description: string;
    firstSeen: string;
    marketsTraded: number;
    trades: number;
  };
  "activity-summary": {
    marketId: string;
    trades: number;
    participants: number;
    window: { start: string; end: string };
    description: string;
  };
}
export type CapabilityResult<K extends MockCapabilityId = MockCapabilityId> = {
  [P in K]: {
    capability: P;
    provenance: "synthetic";
    status: "mock";
    output: CapabilityOutputs[P];
  };
}[K];
export interface CoreDescriptor {
  status: "not_implemented";
  title: string;
  description: string;
  dependencies: string[];
}
export interface PersistenceInfo {
  implementation: "azure";
  description: string;
  resources: {
    path: string;
    store: string;
    resource: string;
    operations: string[];
  }[];
}
