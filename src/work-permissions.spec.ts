import { expect, it } from "vitest";
import {
  createTestAccountProvisionRequestTarget,
  createTestEnvironmentProvisionRequestTarget,
  createTestRepoProvisionRequestTarget,
} from "../test/provision-request.js";
import data from "./data/generated.work-permissions.v1.json" with { type: "json" };
import type { Permissions } from "./type/permissions.js";
import {
  expectedProvisionerPermissions,
  mergePermissions,
  secretWriteUnit,
  workPermissionsFor,
  type WorkUnit,
} from "./work-permissions.js";

it.each`
  workUnit                            | permissions
  ${"dashboard"}                      | ${{ issues: "write" }}
  ${"environmentList"}                | ${{ actions: "read" }}
  ${"requesterConfig"}                | ${{ contents: "read" }}
  ${"secretWrite.actions.account"}    | ${{ organization_secrets: "write" }}
  ${"secretWrite.actions.repo"}       | ${{ secrets: "write" }}
  ${"secretWrite.agents.account"}     | ${{ organization_agent_secrets: "write" }}
  ${"secretWrite.agents.repo"}        | ${{ agent_secrets: "write" }}
  ${"secretWrite.codespaces.account"} | ${{ organization_codespaces_secrets: "write" }}
  ${"secretWrite.codespaces.repo"}    | ${{ codespaces_secrets: "write" }}
  ${"secretWrite.dependabot.account"} | ${{ organization_dependabot_secrets: "write" }}
  ${"secretWrite.dependabot.repo"}    | ${{ dependabot_secrets: "write" }}
  ${"secretWrite.environment"}        | ${{ environments: "write" }}
`(
  "requires $permissions for $workUnit",
  ({
    workUnit,
    permissions,
  }: {
    workUnit: WorkUnit;
    permissions: Permissions;
  }) => {
    expect(workPermissionsFor(workUnit)).toEqual(permissions);
  },
);

it.each(["actions", "agents", "codespaces", "dependabot"] as const)(
  "maps repo %s secrets to a repo work unit",
  (type) => {
    expect(
      secretWriteUnit(
        createTestRepoProvisionRequestTarget(
          type,
          "account-a",
          "repo-a",
          "private",
        ),
      ),
    ).toBe(`secretWrite.${type}.repo`);
  },
);

it.each(["actions", "agents", "codespaces", "dependabot"] as const)(
  "maps account %s secrets to an account work unit",
  (type) => {
    expect(
      secretWriteUnit(
        createTestAccountProvisionRequestTarget(type, "account-a", "private"),
      ),
    ).toBe(`secretWrite.${type}.account`);
  },
);

it("maps environment secrets to the environment work unit", () => {
  expect(
    secretWriteUnit(
      createTestEnvironmentProvisionRequestTarget(
        "account-a",
        "repo-a",
        "env-a",
        "private",
      ),
    ),
  ).toBe("secretWrite.environment");
});

it.each`
  workUnit                            | scope
  ${"dashboard"}                      | ${"repository"}
  ${"environmentList"}                | ${"repository"}
  ${"requesterConfig"}                | ${"repository"}
  ${"secretWrite.actions.account"}    | ${"organization"}
  ${"secretWrite.actions.repo"}       | ${"repository"}
  ${"secretWrite.agents.account"}     | ${"organization"}
  ${"secretWrite.agents.repo"}        | ${"repository"}
  ${"secretWrite.codespaces.account"} | ${"organization"}
  ${"secretWrite.codespaces.repo"}    | ${"repository"}
  ${"secretWrite.dependabot.account"} | ${"organization"}
  ${"secretWrite.dependabot.repo"}    | ${"repository"}
  ${"secretWrite.environment"}        | ${"repository"}
`(
  "has $scope scope for $workUnit",
  ({ workUnit, scope }: { workUnit: WorkUnit; scope: string }) => {
    expect(data.unit[workUnit].scope).toBe(scope);
  },
);

it("expects every work unit for organization installations", () => {
  expect(expectedProvisionerPermissions("Organization")).toEqual({
    issues: "write",
    actions: "read",
    contents: "read",
    organization_secrets: "write",
    secrets: "write",
    organization_agent_secrets: "write",
    agent_secrets: "write",
    organization_codespaces_secrets: "write",
    codespaces_secrets: "write",
    organization_dependabot_secrets: "write",
    dependabot_secrets: "write",
    environments: "write",
  });
});

it("expects only repository work units for user installations", () => {
  expect(expectedProvisionerPermissions("User")).toEqual({
    issues: "write",
    actions: "read",
    contents: "read",
    secrets: "write",
    agent_secrets: "write",
    codespaces_secrets: "write",
    dependabot_secrets: "write",
    environments: "write",
  });
});

it("treats an unknown target type as repository scope", () => {
  expect(expectedProvisionerPermissions("Enterprise")).toEqual(
    expectedProvisionerPermissions("User"),
  );
});

it("keeps the highest access when merging permissions", () => {
  const into: Permissions = { contents: "admin", secrets: "read" };

  mergePermissions(into, { secrets: "write", members: "read" });

  expect(into).toEqual({
    contents: "admin",
    secrets: "write",
    members: "read",
  });

  mergePermissions(into, { secrets: "read" });

  expect(into.secrets).toBe("write");

  mergePermissions(into, { metadata: undefined });

  expect(into).not.toHaveProperty("metadata");
});

it("has a case for every generated work unit", () => {
  expect(Object.keys(data.unit).toSorted()).toEqual([
    "dashboard",
    "environmentList",
    "requesterConfig",
    "secretWrite.actions.account",
    "secretWrite.actions.repo",
    "secretWrite.agents.account",
    "secretWrite.agents.repo",
    "secretWrite.codespaces.account",
    "secretWrite.codespaces.repo",
    "secretWrite.dependabot.account",
    "secretWrite.dependabot.repo",
    "secretWrite.environment",
  ]);
});
