import { azurePersistence } from "./infrastructure/persistence/azure.js";
import { configuration } from "./infrastructure/config.js";
import { notes } from "./domain/capabilities/notes.js";
import { preferences } from "./domain/capabilities/preferences.js";
import { objects } from "./domain/capabilities/objects.js";
export function compose() {
  const storage = azurePersistence(configuration());
  return {
    notes: notes(storage.nosql),
    preferences: preferences(storage.kv),
    objects: objects(storage.objects),
  };
}
export type Services = ReturnType<typeof compose>;
