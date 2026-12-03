// Check generated ARM expressions, not Bicep source: compilation alone can emit
// a copyIndex() in a downstream deployment that has no resource copy loop.
export function assertNoUnscopedCopyIndex(template, path = "template") {
  function check(value, location) {
    if (typeof value === "string") {
      if (
        value.startsWith("[") &&
        !value.startsWith("[[") &&
        /\bcopyIndex\(\s*\)/i.test(value)
      ) {
        throw new Error(
          `${location}: copyIndex() requires a resource copy loop.`,
        );
      }
    } else if (value && typeof value === "object") {
      for (const [key, child] of Object.entries(value))
        check(child, `${location}.${key}`);
    }
  }
  for (const [key, resource] of Object.entries(template.resources ?? {})) {
    const location = `${path}.resources.${resource.name ?? key}`;
    const nested = resource.properties?.template;
    const ownProperties = { ...resource.properties };
    delete ownProperties.template;
    if (!resource.copy)
      check({ ...resource, properties: ownProperties }, location);
    // Each nested deployment has its own resource-loop scope.
    if (nested) assertNoUnscopedCopyIndex(nested, `${location}.template`);
  }
}

// Environment releases may assign pre-created roles, but must not require
// permission to define roles. Only the manual bootstrap template owns these.
export function assertNoRoleDefinitionWrites(template, path = "template") {
  for (const resource of Object.values(template.resources ?? {})) {
    if (
      resource.type?.toLowerCase() === "microsoft.authorization/roledefinitions"
    ) {
      throw new Error(
        `${path}: role definitions belong in the manual bootstrap template.`,
      );
    }
    if (resource.properties?.template)
      assertNoRoleDefinitionWrites(
        resource.properties.template,
        `${path}.${resource.name}`,
      );
  }
}
