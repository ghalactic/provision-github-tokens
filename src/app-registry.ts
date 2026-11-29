import { debug } from "@actions/core";
import { isSufficientAccess, isWriteAccess } from "./access-level.js";
import {
  isRepoRef,
  type AccountOrRepoOrEnvReference,
} from "./github-reference.js";
import { anyPatternMatches, type Pattern } from "./pattern.js";
import {
  isEmptyPermissions,
  missingPermissions,
  permissionAccess,
} from "./permissions.js";
import type { RepoRegistry } from "./repo-registry.js";
import type { TokenRequest } from "./token-request.js";
import type { App, Installation, Repo } from "./type/github-api.js";
import type { AppInputIssuer, AppInputProvisioner } from "./type/input.js";
import type { Permissions } from "./type/permissions.js";

export type AppRegistry = {
  readonly apps: Record<number, AppRegistration>;
  readonly installations: Record<number, InstallationRegistration>;
  readonly provisioners: Record<number, InstallationRegistration>;
  registerApp: (app: AppRegistration) => void;
  registerInstallation: (installation: InstallationRegistration) => void;
  resolveIssuerAccounts: (patterns: Pattern[]) => string[];
  resolveIssuerRepos: (patterns: Pattern[]) => string[];
  resolveProvisionerAccounts: (patterns: Pattern[]) => string[];
  resolveProvisionerRepos: (patterns: Pattern[]) => string[];
  findIssuersForRequest: (request: TokenRequest) => InstallationRegistration[];
  findProvisioners: (query: ProvisionerQuery) => InstallationRegistration[];
};

export type ProvisionerQuery = {
  target: AccountOrRepoOrEnvReference;
  permissions: Permissions;
};

export type AppRegistration = {
  app: App;
  issuer: AppInputIssuer;
  provisioner: AppInputProvisioner;
};

export type InstallationRegistration = {
  installation: Installation;
  repos: Repo[];
};

export function createAppRegistry(repoRegistry: RepoRegistry): AppRegistry {
  const apps: Record<number, AppRegistration> = {};
  const accountsByInstallation: Record<number, string> = {};
  const appsByInstallation: Record<number, AppRegistration> = {};
  const installations: Record<number, InstallationRegistration> = {};
  const issuers: Record<number, InstallationRegistration> = {};
  const issuerAccounts = new Set<string>();
  const issuerRepos = new Set<string>();
  const provisioners: Record<number, InstallationRegistration> = {};
  const provisionersByRepo: Record<string, Set<InstallationRegistration>> = {};
  const provisionerAccounts = new Set<string>();
  const provisionerRepos = new Set<string>();

  return {
    apps,
    installations,

    get provisioners() {
      return provisioners;
    },

    registerApp: (registration) => {
      apps[registration.app.id] = registration;
    },

    registerInstallation: (registration) => {
      const appReg = apps[registration.installation.app_id];

      if (!appReg) {
        throw new Error(
          `App ${registration.installation.app_id} not registered`,
        );
      }

      const account = installationAccount(registration.installation);

      installations[registration.installation.id] = registration;
      appsByInstallation[registration.installation.id] = appReg;
      accountsByInstallation[registration.installation.id] = account;

      for (const r of registration.repos) repoRegistry.register(r);

      if (appReg.issuer.enabled) {
        issuers[registration.installation.id] = registration;
        issuerAccounts.add(account);

        for (const r of registration.repos) issuerRepos.add(r.full_name);
      }

      if (appReg.provisioner.enabled) {
        provisioners[registration.installation.id] = registration;
        provisionerAccounts.add(account);

        for (const r of registration.repos) {
          const repoKey = `${r.owner.login}/${r.name}`;

          provisionerRepos.add(r.full_name);
          (provisionersByRepo[repoKey] ??= new Set()).add(registration);
        }
      }
    },

    resolveIssuerAccounts: (patterns) => {
      return Array.from(issuerAccounts).filter((account) =>
        anyPatternMatches(patterns, account),
      );
    },

    resolveIssuerRepos: (patterns) => {
      return Array.from(issuerRepos).filter((repo) =>
        anyPatternMatches(patterns, repo),
      );
    },

    resolveProvisionerAccounts: (patterns) => {
      return Array.from(provisionerAccounts).filter((account) =>
        anyPatternMatches(patterns, account),
      );
    },

    resolveProvisionerRepos: (patterns) => {
      return Array.from(provisionerRepos).filter((repo) =>
        anyPatternMatches(patterns, repo),
      );
    },

    findIssuersForRequest: (request) => {
      // Disallow empty permissions requests
      if (isEmptyPermissions(request.tokenDec.permissions)) return [];

      const tokenHasRole = typeof request.tokenDec.as === "string";
      const tokenPerms = Object.keys(request.tokenDec.permissions);

      // Require an explicit role for write/admin access
      if (!tokenHasRole) {
        for (const permission of tokenPerms) {
          if (
            isWriteAccess(
              permissionAccess(request.tokenDec.permissions, permission),
            )
          ) {
            return [];
          }
        }
      }

      const tokenRepos: Record<string, true> = Array.isArray(request.repos)
        ? request.repos.reduce(
            (repos, name) => {
              repos[name] = true;
              return repos;
            },
            {} as Record<string, true>,
          )
        : {};

      const found: InstallationRegistration[] = [];

      for (const installationId in issuers) {
        const instReg = issuers[installationId];
        const { installation, repos } = instReg;

        if (
          accountsByInstallation[installationId] !== request.tokenDec.account
        ) {
          continue;
        }

        const appReg = appRegForInstReg(instReg);

        if (tokenHasRole) {
          let appHasRole = false;

          for (const role of appReg.issuer.roles) {
            if (role === request.tokenDec.as) {
              appHasRole = true;

              break;
            }
          }

          if (!appHasRole) continue;
        }

        let permMatchCount = 0;
        let repoMatchCount = 0;

        for (const permission of tokenPerms) {
          if (
            isSufficientAccess(
              permissionAccess(installation.permissions, permission),
              permissionAccess(request.tokenDec.permissions, permission),
            )
          ) {
            ++permMatchCount;
          }
        }

        if (permMatchCount !== tokenPerms.length) continue;

        if (installation.repository_selection === "all") {
          found.push(instReg);

          continue;
        }

        for (const repo of repos) if (tokenRepos[repo.name]) ++repoMatchCount;

        if (repoMatchCount !== request.repos.length) continue;

        found.push(instReg);
      }

      return found;
    },

    findProvisioners: ({ target, permissions }) => {
      const repoName = isRepoRef(target)
        ? `${target.account}/${target.repo}`
        : undefined;
      const candidates = repoName
        ? Array.from(provisionersByRepo[repoName] ?? [])
        : Object.values(provisioners);
      const found: InstallationRegistration[] = [];

      for (const instReg of candidates) {
        const { installation } = instReg;

        if (accountsByInstallation[installation.id] !== target.account) {
          continue;
        }

        if (installation.suspended_at) {
          debug(
            `Skipping suspended provisioner app ${installation.app_id} ` +
              `installation ${installation.id}`,
          );

          continue;
        }

        const missing = missingPermissions(
          installation.permissions,
          permissions,
        );

        if (Object.keys(missing).length > 0) {
          debug(
            `Skipping provisioner app ${installation.app_id} ` +
              `installation ${installation.id} ` +
              `because it's missing permissions ${JSON.stringify(missing)}`,
          );

          continue;
        }

        found.push(instReg);
      }

      return found;
    },
  };

  function appRegForInstReg(
    instReg: InstallationRegistration,
  ): AppRegistration {
    const appReg = appsByInstallation[instReg.installation.id];

    /* istanbul ignore next - Prevented at registration time - @preserve */
    if (!appReg) {
      throw new Error(
        "Invariant violation: " +
          `App ${instReg.installation.app_id} not registered`,
      );
    }

    return appReg;
  }

  function installationAccount(installation: Installation): string {
    /* istanbul ignore next - Prevented at discovery time - @preserve*/
    if (
      !installation.account ||
      !("login" in installation.account) ||
      typeof installation.account.login !== "string"
    ) {
      throw new Error(
        "Invariant violation: " +
          `Installation ${installation.id} ` +
          "isn't associated with a named account",
      );
    }

    return installation.account.login;
  }
}
