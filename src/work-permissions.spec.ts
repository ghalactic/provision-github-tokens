import { expect, it } from "vitest";
import {
  createTestAccountProvisionRequestTarget,
  createTestEnvironmentProvisionRequestTarget,
  createTestRepoProvisionRequestTarget,
} from "../test/provision-request.js";
import data from "./data/generated.work-permissions.json" with { type: "json" };
import type { Permissions } from "./type/permissions.js";
import {
  expectedProvisionerPermissions,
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

it("rejects an unknown target type", () => {
  expect(() => expectedProvisionerPermissions("Enterprise")).toThrow(
    'Invariant violation: unknown installation target type "Enterprise"',
  );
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
