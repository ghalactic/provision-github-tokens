import { isSufficientAccess } from "./access-level.js";
import type { PermissionAccess, Permissions } from "./type/permissions.js";

export function permissionAccess(
  permissions: Permissions,
  permission: string,
): PermissionAccess {
  return permissions[permission] ?? "none";
}

export function isEmptyPermissions(permissions: Permissions): boolean {
  for (const access of Object.values(permissions)) {
    switch (access) {
      case "read":
      case "write":
      case "admin":
        return false;
    }
  }

  return true;
}

export function isSufficientPermissions(
  have: Permissions,
  want: Permissions,
): boolean {
  if (isEmptyPermissions(want)) throw new Error("Empty permissions");

  for (const permission of Object.keys(want)) {
    if (!isPermissionSufficient(have, want, permission)) return false;
  }

  return true;
}

export function missingPermissions(
  have: Permissions,
  want: Permissions,
): Permissions {
  const missing: Permissions = {};

  for (const permission of Object.keys(want)) {
    if (!isPermissionSufficient(have, want, permission)) {
      missing[permission] = permissionAccess(want, permission);
    }
  }

  return missing;
}

function isPermissionSufficient(
  have: Permissions,
  want: Permissions,
  permission: string,
): boolean {
  return isSufficientAccess(
    permissionAccess(have, permission),
    permissionAccess(want, permission),
  );
}

export function effectivePermissions(
  permissions: Permissions,
): [string, PermissionAccess][] {
  const entries: [string, PermissionAccess][] = [];

  for (const [name, access = "none"] of Object.entries(permissions)) {
    if (access !== "none") entries.push([name, access]);
  }

  entries.sort(([a], [b]) => a.localeCompare(b));

  return entries;
}
