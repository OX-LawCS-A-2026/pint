import type { CapabilityInputs, CapabilityResult } from "@pint/contracts";
import { validKey } from "../../shared/errors.js";

/** Fixed sample output, not a calculation, anomaly score, or detection signal. */
export async function activitySummary(
  input: CapabilityInputs["activity-summary"],
): Promise<CapabilityResult<"activity-summary">> {
  const marketId = validKey(input.marketId);
  return {
    capability: "activity-summary",
    status: "mock",
    provenance: "synthetic",
    output: {
      marketId,
      trades: 24,
      participants: 8,
      window: { start: "2026-11-01T00:00:00Z", end: "2026-11-02T00:00:00Z" },
      description:
        "Fixed synthetic counts. No market activity was retrieved or analysed.",
    },
  };
}
