import data from "./data/work-permissions.json" with { type: "json" };
import type { Permissions } from "./type/permissions.js";

export type WorkUnit = keyof typeof data.unit;

export function permissionsFor(workUnit: WorkUnit): Permissions {
  // eslint-disable-next-line typescript/no-unsafe-type-assertion
  return data.unit[workUnit].permissions as Permissions;
}
