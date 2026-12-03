#!/usr/bin/env node
// Local CLI simulator for the setup regression test; never contacts Azure.
import { readFileSync, writeFileSync } from "node:fs";
const path = process.env.PINT_SETUP_FIXTURE;
const state = JSON.parse(readFileSync(path, "utf8"));
const args = process.argv.slice(2);
const value = (flag) => args[args.indexOf(flag) + 1];
const command = args.slice(0, 3).join(" ");
state.calls.push(args);
let result;
if (args.includes("--all") && args.includes("--scope"))
  throw new Error("group or scope are not required when --all is used");
if (args[0] === "account")
  result = args[1] === "show" ? { tenantId: "tenant" } : undefined;
else if (args[0] === "provider") {
  if (args[1] === "list") result = state.providers;
  else {
    if (args.includes("--wait"))
      throw new Error("Global registration must not block identity setup.");
    const provider = state.providers.find(
      (p) => p.namespace.toLowerCase() === value("--namespace").toLowerCase(),
    );
    provider.registrationState = "Registering";
    result = provider;
  }
} else if (args[0] === "group") result = {};
else if (command === "deployment group create") {
  if (value("--template-file") !== "infra/bootstrap-roles.bicep")
    throw new Error("Unexpected setup deployment.");
  result = {};
} else if (command === "role definition list") result = [state.role];
else if (command === "role assignment list")
  result = state.assignments.filter(
    (a) =>
      a.principalId === value("--assignee-object-id") &&
      a.scope.toLowerCase() === value("--scope").toLowerCase(),
  );
else if (command === "role assignment create") {
  result = {
    principalId: value("--assignee-object-id"),
    scope: value("--scope"),
    roleDefinitionId: value("--role"),
    roleDefinitionName: value("--role"),
  };
  state.assignments.push(result);
} else if (command === "ad app list")
  result = state.apps.filter(
    (app) => app.displayName === value("--display-name"),
  );
else if (command === "ad app create") {
  const name = value("--display-name");
  result = { displayName: name, id: `${name}-object`, appId: `${name}-client` };
  state.apps.push(result);
} else if (command === "ad sp list")
  result = state.principals.filter(
    (p) => value("--filter") === `appId eq '${p.appId}'`,
  );
else if (command === "ad sp create") {
  result = { id: `${value("--id")}-principal`, appId: value("--id") };
  state.principals.push(result);
} else if (command === "ad app federated-credential") {
  const id = value("--id");
  if (args[3] === "list") result = state.credentials[id] ?? [];
  else {
    const parameters = JSON.parse(readFileSync(value("--parameters"), "utf8"));
    if (args[3] === "update") {
      result = state.credentials[id].find(
        (credential) => credential.id === value("--federated-credential-id"),
      );
      if (!result) throw new Error("Federated credential does not exist.");
      Object.assign(result, parameters);
    } else {
      result = { id: `credential-${id}`, ...parameters };
      (state.credentials[id] ??= []).push(result);
    }
  }
} else throw new Error(`Unexpected command: ${args.join(" ")}`);
writeFileSync(path, JSON.stringify(state));
if (result !== undefined) console.log(JSON.stringify(result));
