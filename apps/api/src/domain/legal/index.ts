import type { LegalModuleDescriptor } from "@pint/contracts";
import { DomainError } from "../../shared/errors.js";

// Metadata only. These are slots for future work, not assertions about the law.
const modules: LegalModuleDescriptor[] = [
  {
    id: "us-framework",
    title: "US legal framework",
    description:
      "Reserved for the team's future US legal framework. Scope, sources, and criteria remain undefined.",
    status: "placeholder",
  },
  {
    id: "information-criteria",
    title: "Information criteria",
    description:
      "Reserved for future research into information-related criteria. No content or evaluation logic is defined.",
    status: "placeholder",
  },
];

export function createLegalRegistry() {
  return {
    list: () => structuredClone(modules),
    get(id: string) {
      const module = modules.find((entry) => entry.id === id);
      if (!module)
        throw new DomainError("not_found", "Legal module not found.");
      return structuredClone(module);
    },
  };
}
export type LegalRegistry = ReturnType<typeof createLegalRegistry>;
