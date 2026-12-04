import type { CapabilityInputs, CapabilityResult } from "@pint/contracts";
import { validKey } from "../../shared/errors.js";

/** Mock activity metadata; it does not identify a person or attribute a wallet. */
export async function participantProfile(
  input: CapabilityInputs["participant-profile"],
): Promise<CapabilityResult<"participant-profile">> {
  const participantId = validKey(input.participantId);
  return {
    capability: "participant-profile",
    status: "mock",
    provenance: "synthetic",
    output: {
      participantId,
      description:
        "Invented activity profile. Counts are fixed examples, not observations about this participant.",
      firstSeen: "2026-11-01T09:00:00Z",
      marketsTraded: 3,
      trades: 12,
    },
  };
}
