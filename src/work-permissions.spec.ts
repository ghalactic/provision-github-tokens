import { expect, it } from "vitest";
import data from "./data/generated.work-permissions.v1.json" with { type: "json" };
import type { Permissions } from "./type/permissions.js";
import { permissionsFor, type WorkUnit } from "./work-permissions.js";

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
    expect(permissionsFor(workUnit)).toEqual(permissions);
  },
);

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
