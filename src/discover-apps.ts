import { debug, info, error as logError, warning } from "@actions/core";
import type { AppRegistry } from "./app-registry.js";
import { errorMessage } from "./error.js";
import {
  handleRequestError,
  type Octokit,
  type OctokitFactory,
} from "./octokit.js";
import { isEmptyPermissions, missingPermissions } from "./permissions.js";
import { pluralize } from "./pluralize.js";
import type { App, Installation, InstallationRepo } from "./type/github-api.js";
import type { AppInput } from "./type/input.js";
import type { Permissions } from "./type/permissions.js";
import { expectedProvisionerPermissions } from "./work-permissions.js";

export const INSTALLATION_ISSUES_SENTENCE =
  "One or more app installations are suspended or missing required " +
  "permissions. Re-run with debug logging enabled for details.";

export async function discoverApps(
  octokitFactory: OctokitFactory,
  appRegistry: AppRegistry,
  appsInput: AppInput[],
): Promise<DiscoverAppsResult> {
  let appIndex = 0;
  let appCount = 0;
  let instCount = 0;
  let installationIssueCount = 0;

  for (const appInput of appsInput) {
    try {
      const discovery = await discoverApp(
        octokitFactory,
        appRegistry,
        appsInput,
        appInput,
        appIndex++,
      );

      instCount += discovery.successCount;
      installationIssueCount += discovery.issueCount;

      ++appCount;
    } catch (cause) {
      debug(`Failed to discover app ${appInput.appId}: ${errorMessage(cause)}`);
      logError(`Failed to discover app at index ${appIndex}`);
    }
  }

  info(
    `Discovered ${pluralize(instCount, "installation", "installations")} ` +
      `of ${pluralize(appCount, "app", "apps")}`,
  );

  if (installationIssueCount > 0) {
    warning(`⚠️ ${INSTALLATION_ISSUES_SENTENCE}`);
  }

  return { installationIssueCount };
}

async function discoverApp(
  octokitFactory: OctokitFactory,
  appRegistry: AppRegistry,
  appsInput: AppInput[],
  appInput: AppInput,
  appIndex: number,
): Promise<InstallationsDiscovery> {
  if (!appInput.issuer.enabled && !appInput.provisioner.enabled) {
    debug(`Skipping discovery of disabled app ${appInput.appId}`);

    return { successCount: 0, failureCount: 0, issueCount: 0 };
  }

  const appOctokit = octokitFactory.appOctokit(appsInput, appInput.appId);
  let app: App | null;

  try {
    ({ data: app } = await appOctokit.rest.apps.getAuthenticated());
  } catch (error) {
    handleRequestError(error, {
      401: () => {
        debug(`App ${appInput.appId} has incorrect credentials - skipping`);
        warning(
          `App at index ${appIndex} has incorrect credentials - skipping`,
        );
      },
      404: () => {
        debug(`App ${appInput.appId} not found - skipping`);
        warning(`App at index ${appIndex} not found - skipping`);
      },
    });

    return { successCount: 0, failureCount: 0, issueCount: 0 };
  }

  /* istanbul ignore next - @preserve */
  if (!app) {
    debug(`App ${appInput.appId} can't access itself`);

    throw new Error(
      `Invariant violation: App at index ${appIndex} can't access itself`,
    );
  }

  debug(`Discovered app ${JSON.stringify(app.name)} (${app.slug} / ${app.id})`);

  if (appInput.issuer.enabled) {
    const roles =
      appInput.issuer.roles.length < 1
        ? "no roles"
        : `roles ${JSON.stringify(appInput.issuer.roles)}`;

    debug(`App ${app.id} is a token issuer with ${roles}`);
  }

  if (appInput.provisioner.enabled) {
    debug(`App ${app.id} is a token provisioner`);
  }

  appRegistry.registerApp({
    app,
    issuer: appInput.issuer,
    provisioner: appInput.provisioner,
  });

  const discovery = await discoverInstallations(
    octokitFactory,
    appRegistry,
    appsInput,
    appInput,
    appOctokit,
    app,
    appIndex,
  );

  debug(
    "Discovered " +
      `${pluralize(discovery.successCount, "installation", "installations")} ` +
      `of ${JSON.stringify(app.name)}`,
  );

  if (discovery.failureCount > 0) {
    debug(
      "Failed to discover " +
        `${pluralize(discovery.failureCount, "installation", "installations")} ` +
        `of ${JSON.stringify(app.name)}`,
    );
  }

  return discovery;
}

async function discoverInstallations(
  octokitFactory: OctokitFactory,
  appRegistry: AppRegistry,
  appsInput: AppInput[],
  appInput: AppInput,
  appOctokit: Octokit,
  app: App,
  appIndex: number,
): Promise<InstallationsDiscovery> {
  const installationPages = appOctokit.paginate.iterator(
    appOctokit.rest.apps.listInstallations,
  );
  let successCount = 0;
  let failureCount = 0;
  let issueCount = 0;

  for await (const { data: installations } of installationPages) {
    for (const installation of installations) {
      const outcome = await discoverInstallation(
        octokitFactory,
        appRegistry,
        appsInput,
        appInput,
        app,
        installation,
      );

      if (outcome.registered) ++successCount;
      if (outcome.hasIssues) ++issueCount;

      if (outcome.failure) {
        ++failureCount;
        logInstallationFailure(
          installation,
          appInput,
          appIndex,
          outcome.failure.error,
        );
      }
    }
  }

  return { successCount, failureCount, issueCount };
}

async function discoverInstallation(
  octokitFactory: OctokitFactory,
  appRegistry: AppRegistry,
  appsInput: AppInput[],
  appInput: AppInput,
  app: App,
  installation: Installation,
): Promise<InstallationOutcome> {
  /* istanbul ignore next - never seen without an account login - @preserve */
  const account =
    installation.account && "login" in installation.account
      ? installation.account.login
      : undefined;

  /* istanbul ignore next - never seen without an account login - @preserve */
  if (account == null) {
    debug(
      `Skipping discovery of app ${appInput.appId} ` +
        `installation ${installation.id} ` +
        `because it isn't associated with a named account`,
    );

    return { registered: false, hasIssues: false };
  }

  debug(
    `Discovered app ${appInput.appId} ` +
      `installation ${installation.id} for account ${account}`,
  );

  const suspended = installation.suspended_at != null;
  const missing = appInput.provisioner.enabled
    ? missingPermissions(
        installation.permissions,
        expectedProvisionerPermissions(installation.target_type),
      )
    : {};
  const hasMissingPermissions = Object.keys(missing).length > 0;

  if (suspended || hasMissingPermissions) {
    debugInstallationIssues(appInput, app, installation, account, missing);
  }

  if (suspended) return { registered: false, hasIssues: true };

  try {
    const installationOctokit = octokitFactory.installationOctokit(
      appsInput,
      appInput.appId,
      installation.id,
    );

    const repoPages = installationOctokit.paginate.iterator(
      installationOctokit.rest.apps.listReposAccessibleToInstallation,
    );
    const repos: InstallationRepo[] = [];
    const repoNames: string[] = [];

    for await (const { data } of repoPages) {
      for (const repo of data) {
        repos.push(repo);
        repoNames.push(repo.full_name);
      }
    }

    if (isEmptyPermissions(installation.permissions)) {
      debug(`Installation ${installation.id} has no permissions`);
    } else {
      debug(
        `Installation ${installation.id} has permissions ` +
          JSON.stringify(installation.permissions),
      );
    }

    if (installation.repository_selection === "all") {
      debug(
        `Installation ${installation.id} has access to all repos ` +
          JSON.stringify(repoNames),
      );
    } else if (repos.length < 1) {
      debug(`Installation ${installation.id} has access to no repos`);
    } else {
      debug(
        `Installation ${installation.id} has access to selected repos ` +
          JSON.stringify(repoNames),
      );
    }

    appRegistry.registerInstallation({ installation, repos });
  } catch (error) {
    return {
      registered: false,
      hasIssues: hasMissingPermissions,
      failure: { error },
    };
  }

  return { registered: true, hasIssues: hasMissingPermissions };
}

function logInstallationFailure(
  installation: Installation,
  appInput: AppInput,
  appIndex: number,
  cause: unknown,
): void {
  debug(
    `Failed to discover installation ${installation.id} ` +
      `for app ${appInput.appId}: ${errorMessage(cause)}`,
  );
  logError(`Failed to discover installation for app at index ${appIndex}`);
}

function debugInstallationIssues(
  appInput: AppInput,
  app: App,
  installation: Installation,
  account: string,
  missing: Permissions,
): void {
  const lines: string[] = [
    `App installation ${installation.id} has issues:`,
    `  - App: ${JSON.stringify(app.name)} / ${app.slug} / ${app.id}`,
    `  - Installed in: ${account}`,
    `  - Designation: ${designation(appInput)}`,
  ];

  if (installation.suspended_at != null) {
    const suspendedBy = installation.suspended_by;
    const suspendedAt = installation.suspended_at;

    lines.push(
      suspendedBy
        ? `  - Was suspended at ${suspendedAt} by ${suspendedBy.login}`
        : `  - Was suspended at ${suspendedAt}`,
    );
  }

  const missingNames = Object.keys(missing);

  if (missingNames.length > 0) {
    missingNames.sort((a, b) => a.localeCompare(b));
    lines.push("  - Is missing permissions:");

    for (const permission of missingNames) {
      lines.push(`    - ${permission}: ${missing[permission]}`);
    }
  }

  debug(lines.join("\n"));
}

function designation(appInput: AppInput): string {
  const roles: string[] = [];

  if (appInput.issuer.enabled) roles.push("issuer");
  if (appInput.provisioner.enabled) roles.push("provisioner");

  return roles.join(", ");
}

type DiscoverAppsResult = {
  installationIssueCount: number;
};

type InstallationsDiscovery = {
  successCount: number;
  failureCount: number;
  issueCount: number;
};

type InstallationOutcome = {
  registered: boolean;
  hasIssues: boolean;
  failure?: { error: unknown };
};
