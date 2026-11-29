import { expect, it } from "vitest";
import data from "./data/work-permissions.json" with { type: "json" };
import type { Permissions } from "./type/permissions.js";
import { permissionsFor, type WorkUnit } from "./work-permissions.js";

it("derives the required permissions for every work unit", () => {
  const expected: Record<WorkUnit, Permissions> = {
    dashboard: { issues: "write" },
    environmentList: { actions: "read" },
    requesterConfig: { contents: "read" },
    "secretWrite.actions.account": { organization_secrets: "write" },
    "secretWrite.actions.repo": { secrets: "write" },
    "secretWrite.agents.account": { organization_agent_secrets: "write" },
    "secretWrite.agents.repo": { agent_secrets: "write" },
    "secretWrite.codespaces.account": {
      organization_codespaces_secrets: "write",
    },
    "secretWrite.codespaces.repo": { codespaces_secrets: "write" },
    "secretWrite.dependabot.account": {
      organization_dependabot_secrets: "write",
    },
    "secretWrite.dependabot.repo": { dependabot_secrets: "write" },
    "secretWrite.environment": { environments: "write" },
  };

  expect(Object.keys(data.unit).toSorted()).toEqual(
    Object.keys(expected).toSorted(),
  );

  for (const unit of Object.keys(expected) as WorkUnit[]) {
    expect(permissionsFor(unit)).toEqual(expected[unit]);
  }
});
