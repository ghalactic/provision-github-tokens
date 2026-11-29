import { debug } from "@actions/core";
import { isWriteAccess } from "./access-level.js";
import {
  isRepoRef,
  repoRefToString,
  type AccountOrRepoOrEnvReference,
  type RepoReference,
} from "./github-reference.js";
import { anyPatternMatches, type Pattern } from "./pattern.js";
import {
  isEmptyPermissions,
  missingPermissions,
  permissionAccess,
} from "./permissions.js";
import type { RepoRegistry } from "./repo-registry.js";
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
  findIssuers: (query: IssuerQuery) => InstallationRegistration[];
  findProvisioners: (query: ProvisionerQuery) => InstallationRegistration[];
};

export type IssuerQuery = {
  account: string;
  repos: "all" | RepoReference[];
  permissions: Permissions;
  role?: string;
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

    findIssuers: ({ account, repos, permissions, role }) => {
      // Disallow empty permissions requests
      if (isEmptyPermissions(permissions)) return [];

      // Require an explicit role for write/admin access
      if (typeof role === "undefined") {
        for (const permission of Object.keys(permissions)) {
          if (isWriteAccess(permissionAccess(permissions, permission))) {
            return [];
          }
        }
      }

      const requiredRepos = new Set<string>();

      if (repos !== "all") {
        for (const repo of repos) requiredRepos.add(repoRefToString(repo));
      }

      const found: InstallationRegistration[] = [];

      for (const installationId in issuers) {
        const instReg = issuers[installationId];
        const { installation, repos: installationRepos } = instReg;

        if (accountsByInstallation[installationId] !== account) continue;

        if (installation.suspended_at) {
          debug(
            `Skipping suspended issuer app ${installation.app_id} ` +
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
            `Skipping issuer app ${installation.app_id} ` +
              `installation ${installation.id} ` +
              `because it's missing permissions ${JSON.stringify(missing)}`,
          );

          continue;
        }

        if (typeof role !== "undefined") {
          const appReg = appRegForInstReg(instReg);
          let appHasRole = false;

          for (const appRole of appReg.issuer.roles) {
            if (appRole === role) {
              appHasRole = true;

              break;
            }
          }

          if (!appHasRole) continue;
        }

        if (repos === "all") {
          if (installation.repository_selection !== "all") continue;
        } else if (
          requiredRepos.size > 0 &&
          installation.repository_selection !== "all"
        ) {
          const installationRepoNames = new Set<string>();

          for (const repo of installationRepos) {
            installationRepoNames.add(repo.full_name);
          }

          let reachesAllRepos = true;

          for (const requiredRepo of requiredRepos) {
            if (!installationRepoNames.has(requiredRepo)) {
              reachesAllRepos = false;

              break;
            }
          }

          if (!reachesAllRepos) continue;
        }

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
