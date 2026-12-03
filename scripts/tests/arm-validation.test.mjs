import { test } from "node:test";
import assert from "node:assert/strict";
import {
  assertNoUnscopedCopyIndex,
  assertNoRoleDefinitionWrites,
} from "../arm-validation.mjs";

test("rejects leaked module-loop indices in downstream parameters and dependencies", () => {
  const expression =
    "[reference(resourceId(variables('groups')[copyIndex()], 'network-dev')).outputs.subnetId.value]";
  for (const properties of [
    { parameters: { subnetIds: { value: [expression] } } },
    {},
  ]) {
    const resource = { name: "cosmos-shared", properties };
    if (!properties.parameters) resource.dependsOn = [expression];
    assert.throws(
      () => assertNoUnscopedCopyIndex({ resources: [resource] }),
      /cosmos-shared.*copyIndex\(\) requires a resource copy loop/,
    );
  }
});

test("accepts resource copy loops and named property-loop indices", () => {
  assert.doesNotThrow(() =>
    assertNoUnscopedCopyIndex({
      resources: [
        {
          name: "[format('role-{0}', copyIndex())]",
          copy: { name: "roles", count: 2 },
        },
        {
          name: "account",
          properties: {
            virtualNetworkRules: {
              copy: [
                {
                  name: "rules",
                  count: 2,
                  input: "[parameters('subnetIds')[copyIndex('rules')]]",
                },
              ],
            },
          },
        },
      ],
    }),
  );
});

test("resets the copy scope at an inner deployment template", () => {
  assert.throws(
    () =>
      assertNoUnscopedCopyIndex({
        resources: [
          {
            name: "network",
            copy: { name: "networks", count: 2 },
            properties: {
              template: {
                resources: [
                  { name: "child", properties: { value: "[copyIndex()]" } },
                ],
              },
            },
          },
        ],
      }),
    /child.*copyIndex/,
  );
});

test("does not treat plain text or escaped literal expressions as ARM calls", () => {
  assert.doesNotThrow(() =>
    assertNoUnscopedCopyIndex({
      resources: [
        {
          name: "app",
          properties: {
            description: "copyIndex() documentation",
            literal: "[[copyIndex()]",
          },
        },
      ],
    }),
  );
});

test("CI templates can assign roles but cannot write role definitions", () => {
  assert.doesNotThrow(() =>
    assertNoRoleDefinitionWrites({
      resources: [
        { type: "Microsoft.Authorization/roleAssignments", name: "runtime" },
      ],
    }),
  );
  assert.throws(
    () =>
      assertNoRoleDefinitionWrites({
        resources: [
          {
            name: "cosmos-access",
            properties: {
              template: {
                resources: [
                  {
                    type: "Microsoft.Authorization/roleDefinitions",
                    name: "provisioner",
                  },
                ],
              },
            },
          },
        ],
      }),
    /manual bootstrap/,
  );
});
