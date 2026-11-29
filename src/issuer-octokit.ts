import stringify from "fast-json-stable-stringify";
import type {
  AppRegistry,
  InstallationRegistration,
  IssuerQuery,
} from "./app-registry.js";
import { repoRefToString } from "./github-reference.js";
import type { Octokit, OctokitFactory } from "./octokit.js";
import { orderCandidates } from "./order-candidates.js";
import type { AppInput } from "./type/input.js";

export type IssuerCandidate = {
  octokit: Octokit;
  issuer: InstallationRegistration;
};

export type FindIssuerOctokit = (query: IssuerQuery) => IssuerCandidate[];

export function createFindIssuerOctokit(
  octokitFactory: OctokitFactory,
  appRegistry: AppRegistry,
  appsInput: AppInput[],
): FindIssuerOctokit {
  return (query) => {
    const regs = orderCandidates(
      issuerWorkKey(query),
      appRegistry.findIssuers(query),
      (reg) => reg.installation.app_id,
    );
    const candidates: IssuerCandidate[] = [];

    for (const reg of regs) {
      candidates.push({
        octokit: octokitFactory.installationOctokit(
          appsInput,
          reg.installation.app_id,
          reg.installation.id,
        ),
        issuer: reg,
      });
    }

    return candidates;
  };
}

function issuerWorkKey({
  account,
  repos,
  permissions,
  role,
}: IssuerQuery): string {
  const repoNames: string[] = [];

  if (repos !== "all") {
    for (const repo of repos) repoNames.push(repoRefToString(repo));

    repoNames.sort();
  }

  return stringify({
    account,
    permissions,
    repos: repos === "all" ? "all" : repoNames,
    role,
  });
}
