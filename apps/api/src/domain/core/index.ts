import type { CoreDescriptor } from "@pint/contracts";
import type { DataLayer } from "../data/index.js";
import type { LegalRegistry } from "../legal/index.js";
import type { Capabilities } from "../capabilities/index.js";
import type { Persistence } from "../../infrastructure/persistence/service.js";

export interface CoreDependencies {
  data: DataLayer;
  legal: LegalRegistry;
  capabilities: Capabilities;
  persistence: Persistence;
}

export function createCore(_dependencies: CoreDependencies) {
  // Reserved for the main algorithm. Agree its input/output and signal model
  // before adding orchestration. Inspection must not execute dependencies.
  return {
    describe(): CoreDescriptor {
      return {
        status: "not_implemented",
        title: "Signal coordinator",
        description:
          "The future algorithm will combine data, legal modules, and capabilities to calculate signals. Its inputs, outputs, and execution flow remain undefined.",
        dependencies: [
          "Data layer",
          "Legal Registry",
          "Capabilities",
          "Persistence",
        ],
      };
    },
  };
}
