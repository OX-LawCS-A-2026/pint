import type { HttpMethod } from "@azure/functions";
import type { EndpointHandler } from "./http.js";
import { health } from "./handlers/health.js";
import * as data from "./handlers/data.js";
import * as legal from "./handlers/legal.js";
import * as capabilities from "./handlers/capabilities.js";
import * as core from "./handlers/core.js";
import * as persistence from "./handlers/persistence.js";

export interface Route {
  name: string;
  method: HttpMethod;
  /** Relative to the Functions host's /api prefix. */
  path: string;
  handler: EndpointHandler;
}

/** The complete endpoint inventory. Each row becomes a native Azure Function. */
export const routes: readonly Route[] = [
  { name: "health", method: "GET", path: "health", handler: health },

  // Data layer
  {
    name: "listSources",
    method: "GET",
    path: "data/sources",
    handler: data.listSources,
  },
  {
    name: "listMarkets",
    method: "GET",
    path: "data/markets",
    handler: data.listMarkets,
  },
  {
    name: "getMarket",
    method: "GET",
    path: "data/markets/{id}",
    handler: data.getMarket,
  },

  // Legal Registry
  {
    name: "listLegalModules",
    method: "GET",
    path: "legal-modules",
    handler: legal.listModules,
  },
  {
    name: "getLegalModule",
    method: "GET",
    path: "legal-modules/{id}",
    handler: legal.getModule,
  },

  // Capabilities: explicit endpoints, not dynamic module execution
  {
    name: "listCapabilities",
    method: "GET",
    path: "capabilities",
    handler: capabilities.listCapabilities,
  },
  {
    name: "searchPublicInformation",
    method: "POST",
    path: "capabilities/public-information-search/run",
    handler: capabilities.searchPublicInformation,
  },
  {
    name: "profileParticipant",
    method: "POST",
    path: "capabilities/participant-profile/run",
    handler: capabilities.profileParticipant,
  },
  {
    name: "summarizeActivity",
    method: "POST",
    path: "capabilities/activity-summary/run",
    handler: capabilities.summarizeActivity,
  },

  // Storage examples: the working persistence-backed capability
  {
    name: "createNote",
    method: "POST",
    path: "notes",
    handler: capabilities.createNote,
  },
  {
    name: "getNote",
    method: "GET",
    path: "notes/{id}",
    handler: capabilities.getNote,
  },
  {
    name: "updateNote",
    method: "PUT",
    path: "notes/{id}",
    handler: capabilities.updateNote,
  },
  {
    name: "deleteNote",
    method: "DELETE",
    path: "notes/{id}",
    handler: capabilities.deleteNote,
  },

  {
    name: "writePreference",
    method: "PUT",
    path: "preferences/{partitionKey}/{rowKey}",
    handler: capabilities.writePreference,
  },
  {
    name: "getPreference",
    method: "GET",
    path: "preferences/{partitionKey}/{rowKey}",
    handler: capabilities.getPreference,
  },
  {
    name: "deletePreference",
    method: "DELETE",
    path: "preferences/{partitionKey}/{rowKey}",
    handler: capabilities.deletePreference,
  },
  {
    name: "writeObject",
    method: "PUT",
    path: "objects/{key}",
    handler: capabilities.writeObject,
  },
  {
    name: "getObject",
    method: "GET",
    path: "objects/{key}",
    handler: capabilities.getObject,
  },
  {
    name: "deleteObject",
    method: "DELETE",
    path: "objects/{key}",
    handler: capabilities.deleteObject,
  },

  // Core: inspection only
  {
    name: "describeCore",
    method: "GET",
    path: "core",
    handler: core.describeCore,
  },

  // Persistence catalogue
  {
    name: "describePersistence",
    method: "GET",
    path: "persistence",
    handler: persistence.describePersistence,
  },
];
