import type { CapabilityDescriptor } from "@pint/contracts";
import type { Persistence } from "../../infrastructure/persistence/service.js";
import { createStorageExamples } from "./storage-examples.js";
import { publicInformationSearch } from "./public-information-search.js";
import { participantProfile } from "./participant-profile.js";
import { activitySummary } from "./activity-summary.js";

const descriptors: CapabilityDescriptor[] = [
  {
    id: "public-information-search",
    title: "Public-information search",
    description:
      "Find public context for an event. Returns one synthetic announcement.",
    status: "mock",
    input: {
      field: "query",
      label: "Search query",
      example: "Demo satellite launch",
    },
  },
  {
    id: "participant-profile",
    title: "Participant profile",
    description:
      "Inspect a participant's activity footprint. Returns a synthetic profile.",
    status: "mock",
    input: {
      field: "participantId",
      label: "Participant ID",
      example: "participant-demo-01",
    },
  },
  {
    id: "activity-summary",
    title: "Activity summary",
    description:
      "Inspect a market's trading activity. Returns fixed synthetic counts.",
    status: "mock",
    input: {
      field: "marketId",
      label: "Market ID",
      example: "polymarket-demo-launch",
    },
  },
  {
    id: "storage-examples",
    title: "Storage examples",
    description:
      "Working notes, preferences, and files that delegate to shared persistence.",
    status: "persistence",
  },
];

export function createCapabilities(persistence: Persistence) {
  // Explicit methods keep inputs typed; this is not a plugin execution engine.
  return {
    list: () => structuredClone(descriptors),
    storageExamples: createStorageExamples(persistence),
    publicInformationSearch,
    participantProfile,
    activitySummary,
  };
}
export type Capabilities = ReturnType<typeof createCapabilities>;
