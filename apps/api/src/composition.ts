import { azurePersistence } from "./infrastructure/persistence/azure.js";
import { configuration } from "./infrastructure/config.js";
import {
  createPersistence,
  type Persistence,
} from "./infrastructure/persistence/service.js";
import { createDataLayer } from "./domain/data/index.js";
import { createLegalRegistry } from "./domain/legal/index.js";
import { createCapabilities } from "./domain/capabilities/index.js";
import { createCore } from "./domain/core/index.js";

export function compose(
  options: {
    persistence?: Persistence;
  } = {},
) {
  const persistence =
    options.persistence ??
    createPersistence(() => azurePersistence(configuration()));
  const data = createDataLayer({ persistence });
  const legal = createLegalRegistry();
  const capabilities = createCapabilities(persistence);
  return {
    persistence,
    data,
    legal,
    capabilities,
    core: createCore({ data, legal, capabilities, persistence }),
  };
}
export type Services = ReturnType<typeof compose>;
