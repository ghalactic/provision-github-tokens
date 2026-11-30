import { isSufficientAccess } from "./access-level.js";
import data from "./data/generated.work-permissions.v1.json" with { type: "json" };
import {
  isRepoProvisionRequestTarget,
  type GitHubAccountProvisionRequestTarget,
  type GitHubRepoProvisionRequestTarget,
  type ProvisionRequestTarget,
} from "./provision-request.js";
import type { Permissions } from "./type/permissions.js";

export type WorkUnit = keyof typeof data.unit;

export function expectedProvisionerPermissions(
  targetType: string,
): Permissions {
  const expected: Permissions = {};

  for (const unit of Object.values(data.unit)) {
    if (targetType !== "Organization" && unit.scope === "organization") {
      continue;
    }

    // eslint-disable-next-line typescript/no-unsafe-type-assertion
    mergePermissions(expected, unit.permissions as Permissions);
  }

  return expected;
}

export function mergePermissions(into: Permissions, from: Permissions): void {
  for (const permission of Object.keys(from)) {
    const access = from[permission];

    if (access === undefined) continue;

    const current = into[permission];

    if (current === undefined || !isSufficientAccess(current, access)) {
      into[permission] = access;
    }
  }
}

export function workPermissionsFor(workUnit: WorkUnit): Permissions {
  // eslint-disable-next-line typescript/no-unsafe-type-assertion
  return data.unit[workUnit].permissions as Permissions;
}

export function secretWriteUnit(target: ProvisionRequestTarget): WorkUnit {
  if (target.type === "environment") return "secretWrite.environment";

  return isRepoProvisionRequestTarget(target)
    ? REPO_SECRET_WRITE_UNITS[target.type]
    : ACCOUNT_SECRET_WRITE_UNITS[target.type];
}

const REPO_SECRET_WRITE_UNITS = {
  actions: "secretWrite.actions.repo",
  agents: "secretWrite.agents.repo",
  codespaces: "secretWrite.codespaces.repo",
  dependabot: "secretWrite.dependabot.repo",
} satisfies Record<GitHubRepoProvisionRequestTarget["type"], WorkUnit>;

const ACCOUNT_SECRET_WRITE_UNITS = {
  actions: "secretWrite.actions.account",
  agents: "secretWrite.agents.account",
  codespaces: "secretWrite.codespaces.account",
  dependabot: "secretWrite.dependabot.account",
} satisfies Record<GitHubAccountProvisionRequestTarget["type"], WorkUnit>;
