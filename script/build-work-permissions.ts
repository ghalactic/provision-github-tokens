import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { GITHUB_API_VERSION } from "../src/github-api-version.ts";

type PermissionEntry = {
  verb: string;
  requestPath: string;
  access: string;
  "server-to-server": boolean;
};

type PermissionData = Record<string, { permissions: PermissionEntry[] }>;

type WorkUnitScope = "organization" | "repository";

type UnitPermissions = {
  endpoints: string[];
  permissions: Record<string, string>;
};

type PermissionSets = {
  organization: Record<string, string>;
  user: Record<string, string>;
};

type DerivedUnit = UnitPermissions & {
  scope: WorkUnitScope;
};

type WorkPermissionsData = {
  $comment: string;
  apiVersion: string;
  permissions: {
    provisioner: PermissionSets;
  };
  unit: Record<string, UnitPermissions>;
};

type Grant = {
  family: string;
  access: string;
  rank: number;
};

const UNIT_ENDPOINTS: Record<string, string[]> = {
  dashboard: [
    "GET /repos/{owner}/{repo}/issues",
    "POST /repos/{owner}/{repo}/issues",
    "PATCH /repos/{owner}/{repo}/issues/{issue_number}",
    "GET /repos/{owner}/{repo}/issues/{issue_number}/comments",
    "POST /repos/{owner}/{repo}/issues/{issue_number}/comments",
    "POST /repos/{owner}/{repo}/labels",
  ],
  environmentList: ["GET /repos/{owner}/{repo}/environments"],
  requesterConfig: [
    "GET /repos/{owner}/{repo}/commits",
    "GET /repos/{owner}/{repo}/contents/{path}",
  ],
  "secretWrite.actions.account": [
    "GET /orgs/{org}/actions/secrets/public-key",
    "PUT /orgs/{org}/actions/secrets/{secret_name}",
  ],
  "secretWrite.actions.repo": [
    "GET /repos/{owner}/{repo}/actions/secrets/public-key",
    "PUT /repos/{owner}/{repo}/actions/secrets/{secret_name}",
  ],
  "secretWrite.agents.account": [
    "GET /orgs/{org}/agents/secrets/public-key",
    "PUT /orgs/{org}/agents/secrets/{secret_name}",
  ],
  "secretWrite.agents.repo": [
    "GET /repos/{owner}/{repo}/agents/secrets/public-key",
    "PUT /repos/{owner}/{repo}/agents/secrets/{secret_name}",
  ],
  "secretWrite.codespaces.account": [
    "GET /orgs/{org}/codespaces/secrets/public-key",
    "PUT /orgs/{org}/codespaces/secrets/{secret_name}",
  ],
  "secretWrite.codespaces.repo": [
    "GET /repos/{owner}/{repo}/codespaces/secrets/public-key",
    "PUT /repos/{owner}/{repo}/codespaces/secrets/{secret_name}",
  ],
  "secretWrite.dependabot.account": [
    "GET /orgs/{org}/dependabot/secrets/public-key",
    "PUT /orgs/{org}/dependabot/secrets/{secret_name}",
  ],
  "secretWrite.dependabot.repo": [
    "GET /repos/{owner}/{repo}/dependabot/secrets/public-key",
    "PUT /repos/{owner}/{repo}/dependabot/secrets/{secret_name}",
  ],
  "secretWrite.environment": [
    "GET /repos/{owner}/{repo}/environments/{environment_name}/secrets/public-key",
    "PUT /repos/{owner}/{repo}/environments/{environment_name}/secrets/{secret_name}",
  ],
};

const ACCESS_RANK: Record<string, number> = { read: 1, write: 2, admin: 3 };

const source = resolve(
  import.meta.dirname,
  "../out/github-app-permissions.json",
);
const destination = resolve(
  import.meta.dirname,
  "../src/data/generated.work-permissions.json",
);

const data = JSON.parse(await readFile(source, "utf8")) as PermissionData;
const grants = indexGrants(data);
const unit: Record<string, UnitPermissions> = {};
const provisioner: PermissionSets = { organization: {}, user: {} };

const workUnits: string[] = [];

for (const workUnit of Object.keys(UNIT_ENDPOINTS)) workUnits.push(workUnit);

workUnits.sort();

for (const workUnit of workUnits) {
  const endpoints = UNIT_ENDPOINTS[workUnit];
  const derived = deriveUnit(workUnit, endpoints);

  unit[workUnit] = { endpoints, permissions: derived.permissions };
  mergePermissions(provisioner.organization, derived.permissions);

  if (derived.scope === "repository") {
    mergePermissions(provisioner.user, derived.permissions);
  }
}

const output: WorkPermissionsData = {
  $comment:
    "Generated from GitHub App permissions for API version " +
    `${GITHUB_API_VERSION}. Do not edit.`,
  apiVersion: GITHUB_API_VERSION,
  permissions: { provisioner },
  unit,
};

await mkdir(dirname(destination), { recursive: true });
await writeFile(destination, JSON.stringify(output, null, 2) + "\n");

function indexGrants(permissionData: PermissionData): Record<string, Grant[]> {
  const found: Record<string, Grant[]> = {};

  for (const family in permissionData) {
    for (const entry of permissionData[family].permissions) {
      if (!entry["server-to-server"]) continue;

      const rank = ACCESS_RANK[entry.access];

      if (rank === undefined) {
        throw new Error(
          `Unknown access "${entry.access}" in permission family "${family}"`,
        );
      }

      const endpoint = `${entry.verb.toUpperCase()} ${entry.requestPath}`;
      const endpointGrants = (found[endpoint] ??= []);
      endpointGrants.push({ family, access: entry.access, rank });
    }
  }

  return found;
}

function deriveUnit(workUnit: string, endpoints: string[]): DerivedUnit {
  const best: Record<string, Grant> = {};
  let common: Set<string> | undefined;

  for (const endpoint of endpoints) {
    const endpointGrants = grants[endpoint];

    if (!endpointGrants) {
      throw new Error(
        `No server-to-server permission grants "${endpoint}" ` +
          `for work unit "${workUnit}"`,
      );
    }

    const families = new Set<string>();

    for (const grant of endpointGrants) {
      families.add(grant.family);

      const current = best[grant.family];

      if (!current || grant.rank > current.rank) best[grant.family] = grant;
    }

    if (!common) {
      common = families;

      continue;
    }

    const remaining = new Set<string>();

    for (const family of common) {
      if (families.has(family)) remaining.add(family);
    }

    common = remaining;
  }

  if (!common || common.size === 0) {
    throw new Error(
      `Work unit "${workUnit}" mixes permission families. ` +
        "Split it into units that each use one family.",
    );
  }

  if (common.size > 1) {
    const families: string[] = [];

    for (const family of common) families.push(family);

    families.sort();

    throw new Error(
      `Work unit "${workUnit}" is granted by more than one permission ` +
        `family (${families.join(", ")}). ` +
        "Split it into units that each use one family.",
    );
  }

  const permissions: Record<string, string> = {};

  for (const family of common) {
    const grant = best[family];

    if (!grant) {
      throw new Error(
        `Work unit "${workUnit}" has no grant for family "${family}"`,
      );
    }

    permissions[family] = grant.access;
  }

  return { endpoints, permissions, scope: deriveScope(workUnit, endpoints) };
}

function mergePermissions(
  into: Record<string, string>,
  from: Record<string, string>,
): void {
  for (const permission of Object.keys(from)) {
    const access = from[permission];
    const current = into[permission];

    if (!current || ACCESS_RANK[access] > ACCESS_RANK[current]) {
      into[permission] = access;
    }
  }
}

function deriveScope(workUnit: string, endpoints: string[]): WorkUnitScope {
  let scope: WorkUnitScope | undefined;

  for (const endpoint of endpoints) {
    const endpointScope = scopeForEndpoint(workUnit, endpoint);

    if (scope === undefined) {
      scope = endpointScope;
    } else if (scope !== endpointScope) {
      throw new Error(
        `Work unit "${workUnit}" mixes ${scope} and ${endpointScope} scopes`,
      );
    }
  }

  if (scope === undefined) {
    throw new Error(`Work unit "${workUnit}" has no endpoints`);
  }

  return scope;
}

function scopeForEndpoint(workUnit: string, endpoint: string): WorkUnitScope {
  const path = endpoint.slice(endpoint.indexOf(" ") + 1);

  if (path.startsWith("/orgs/")) return "organization";
  if (path.startsWith("/repos/")) return "repository";

  throw new Error(
    `Unknown scope for endpoint "${endpoint}" in work unit "${workUnit}"`,
  );
}
