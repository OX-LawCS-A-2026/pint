import type { CapabilityInputs, CapabilityResult } from "@pint/contracts";
import { validText } from "../../shared/errors.js";

/** Mock only: no network requests or real public-information timeline. */
export async function publicInformationSearch(
  input: CapabilityInputs["public-information-search"],
): Promise<CapabilityResult<"public-information-search">> {
  const query = validText(input.query, 1000);
  return {
    capability: "public-information-search",
    status: "mock",
    provenance: "synthetic",
    output: {
      query,
      results: [
        {
          title: "Sample public announcement",
          publishedAt: "2026-11-01T12:00:00Z",
          excerpt:
            "An invented announcement for inspecting the search response shape. No search was performed.",
        },
      ],
    },
  };
}
