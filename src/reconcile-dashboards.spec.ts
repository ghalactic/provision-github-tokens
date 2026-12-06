import { beforeEach, expect, it, vi } from "vitest";
import {
  __getOutput,
  __reset as __resetCore,
} from "../__mocks__/@actions/core.js";
import {
  __getIssueComments,
  __getIssues,
  __getRepoIssueLabels,
  __reset as __resetOctokit,
  __setErrors,
  __setIssueComments,
  __setIssues,
  __setRepoIssueLabels,
  TestRequestError,
} from "../__mocks__/@octokit/action.js";
import { createTestAppRegistry } from "../test/app-registry.js";
import { testContext } from "../test/context.js";
import {
  createTestApps,
  createTestInstallationAccounts,
  createTestIssue,
} from "../test/github-api.js";
import { createTestOctokitFactory } from "../test/octokit-factory.js";
import { createTestProvisionRequest } from "../test/provision-request.js";
import { createTestRepoRegistry } from "../test/repo-registry.js";
import {
  createTestProvisionAuthResult,
  createTestProvisionedResult,
} from "../test/result.js";
import { ValidateError } from "./config/validation.js";
import {
  CONFIG_ISSUE_DASHBOARD_TITLE,
  DASHBOARD_LABEL,
  FAILURE_DASHBOARD_TITLE,
  UNRESOLVED_PATTERN_DASHBOARD_TITLE,
} from "./dashboard.js";
import type { DiscoveredRequester } from "./discover-requesters.js";
import { createGitHubPattern } from "./github-pattern.js";
import { createRepoRef } from "./github-reference.js";
import { createReconcileDashboards } from "./reconcile-dashboards.js";
import type { ProviderConfig } from "./type/provider-config.js";
import type {
  ProvisionAuthResult,
  ProvisionAuthTargetResult,
} from "./type/provision-auth-result.js";
import type { ProvisionResult } from "./type/provision-result.js";

vi.mock("@actions/core");
vi.mock("@octokit/action");

beforeEach(() => {
  __resetCore();
  __resetOctokit();
});

it("creates a dashboard when there are config issues", async () => {
  const [[orgA, [repoA]]] = createTestInstallationAccounts([
    "Organization",
    100,
    "org-a",
    ["repo-a"],
  ]);
  const [[appA, [appAInstallationA]], [appB, [appBInstallationA]]] =
    createTestApps(
      ["App A", { issues: "write" }, [[orgA, "selected"]]],
      ["App B", { metadata: "read" }, [[orgA, "selected"]]],
    );

  const appRegistry = createTestAppRegistry(
    createTestRepoRegistry(),
    {
      app: appA,
      provisioner: true,
      installations: [[appAInstallationA, [repoA]]],
    },
    {
      app: appB,
      provisioner: true,
      installations: [[appBInstallationA, [repoA]]],
    },
  );
  const { findProvisionerOctokit } = createTestOctokitFactory(appRegistry);
  const reconcileDashboards = createReconcileDashboards(findProvisionerOctokit);

  const config: ProviderConfig = {
    dashboards: { enabled: true },
    permissions: { rules: [] },
    provision: { rules: { secrets: [] } },
  };

  const discovered: DiscoveredRequester[] = [
    {
      requester: createRepoRef("org-a", "repo-a"),
      configPath: ".github/ghalactic/provision-github-tokens.yml",
      configSha: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      configError: new ValidateError("Invalid requester configuration", [
        {
          instancePath: "/tokens/token-a/shared",
          schemaPath: "#/properties/tokens/additionalProperties",
          keyword: "additionalProperties",
          params: { additionalProperty: "shared" },
          message: "must NOT have additional properties",
        },
      ]),
    },
  ];

  await reconcileDashboards(
    testContext,
    config,
    discovered,
    [],
    new Map(),
    new Map(),
  );

  expect(__getOutput()).toMatchInlineSnapshot(`
    "::debug::Reconciling token dashboards
    ::debug::Skipping provisioner app 571481606 installation 3349170939 because it's missing permissions {"issues":"write"}
    ::debug::Found 0 open dashboards in org-a/repo-a
    ::debug::Created dashboard label in org-a/repo-a
    Created dashboard https://github.example.com/org-a/repo-a/issues/1
    "
  `);
  expect(__getIssues("org-a", "repo-a")).toEqual([
    expect.objectContaining({
      state: "open",
      title: CONFIG_ISSUE_DASHBOARD_TITLE,
      labels: [{ name: DASHBOARD_LABEL }],
    }),
  ]);
  expect(__getIssueComments("org-a", "repo-a", 1)).toEqual([]);
});

it("creates a dashboard when provisioning fails", async () => {
  const [[orgA, [repoA]]] = createTestInstallationAccounts([
    "Organization",
    100,
    "org-a",
    ["repo-a"],
  ]);
  const [[appA, [appAInstallationA]]] = createTestApps([
    "App A",
    { issues: "write" },
    [[orgA, "selected"]],
  ]);

  const appRegistry = createTestAppRegistry(createTestRepoRegistry(), {
    app: appA,
    provisioner: true,
    installations: [[appAInstallationA, [repoA]]],
  });
  const { findProvisionerOctokit } = createTestOctokitFactory(appRegistry);
  const reconcileDashboards = createReconcileDashboards(findProvisionerOctokit);

  const secret = createTestProvisionAuthResult({
    request: createTestProvisionRequest({
      requester: createRepoRef("org-a", "repo-a"),
    }),
  });
  const [targetResult] = secret.results;

  const provisionResults = new Map<
    ProvisionAuthResult,
    Map<ProvisionAuthTargetResult, ProvisionResult>
  >([[secret, new Map([[targetResult, { type: "NO_TOKEN" }]])]]);

  const config: ProviderConfig = {
    dashboards: { enabled: true },
    permissions: { rules: [] },
    provision: { rules: { secrets: [] } },
  };

  const discovered: DiscoveredRequester[] = [
    {
      requester: createRepoRef("org-a", "repo-a"),
      configPath: ".github/ghalactic/provision-github-tokens.yml",
      configSha: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      config: {
        $schema: "",
        dashboard: { enabled: true },
        tokens: {},
        provision: { secrets: {} },
      },
    },
  ];

  await reconcileDashboards(
    testContext,
    config,
    discovered,
    [],
    new Map(),
    provisionResults,
  );

  expect(__getOutput()).toMatchInlineSnapshot(`
    "::debug::Reconciling token dashboards
    ::debug::Found 0 open dashboards in org-a/repo-a
    ::debug::Created dashboard label in org-a/repo-a
    Created dashboard https://github.example.com/org-a/repo-a/issues/1
    "
  `);
  expect(__getRepoIssueLabels("org-a/repo-a")).toEqual([DASHBOARD_LABEL]);
  expect(__getIssues("org-a", "repo-a")).toEqual([
    expect.objectContaining({
      state: "open",
      title: FAILURE_DASHBOARD_TITLE,
      body: expect.stringContaining("couldn't provision") as string,
      labels: [{ name: DASHBOARD_LABEL }],
    }),
  ]);
  expect(__getIssueComments("org-a", "repo-a", 1)).toEqual([]);
});

it("updates a dashboard when its body is stale", async () => {
  const [[orgA, [repoA]]] = createTestInstallationAccounts([
    "Organization",
    100,
    "org-a",
    ["repo-a"],
  ]);
  const [[appA, [appAInstallationA]]] = createTestApps([
    "App A",
    { issues: "write" },
    [[orgA, "selected"]],
  ]);

  const appRegistry = createTestAppRegistry(createTestRepoRegistry(), {
    app: appA,
    provisioner: true,
    installations: [[appAInstallationA, [repoA]]],
  });
  const { findProvisionerOctokit } = createTestOctokitFactory(appRegistry);
  const reconcileDashboards = createReconcileDashboards(findProvisionerOctokit);

  const secret = createTestProvisionAuthResult({
    request: createTestProvisionRequest({
      requester: createRepoRef("org-a", "repo-a"),
    }),
  });
  const [targetResult] = secret.results;

  const provisionResults = new Map<
    ProvisionAuthResult,
    Map<ProvisionAuthTargetResult, ProvisionResult>
  >([[secret, new Map([[targetResult, { type: "NO_TOKEN" }]])]]);

  const config: ProviderConfig = {
    dashboards: { enabled: true },
    permissions: { rules: [] },
    provision: { rules: { secrets: [] } },
  };

  const discovered: DiscoveredRequester[] = [
    {
      requester: createRepoRef("org-a", "repo-a"),
      configPath: ".github/ghalactic/provision-github-tokens.yml",
      configSha: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      config: {
        $schema: "",
        dashboard: { enabled: true },
        tokens: {},
        provision: { secrets: {} },
      },
    },
  ];

  __setIssues(repoA.full_name, [
    createTestIssue(
      "org-a",
      "repo-a",
      7,
      "open",
      FAILURE_DASHBOARD_TITLE,
      "stale dashboard body",
      [DASHBOARD_LABEL],
    ),
  ]);

  await reconcileDashboards(
    testContext,
    config,
    discovered,
    [],
    new Map(),
    provisionResults,
  );

  const issues = __getIssues("org-a", "repo-a");

  expect(__getOutput()).toMatchInlineSnapshot(`
    "::debug::Reconciling token dashboards
    ::debug::Found 1 open dashboard in org-a/repo-a
    Updated dashboard https://github.example.com/org-a/repo-a/issues/7
    "
  `);
  expect(issues).toHaveLength(1);
  expect(issues[0]).toMatchObject({
    number: 7,
    state: "open",
    title: FAILURE_DASHBOARD_TITLE,
  });
  expect(issues[0].body).toContain("couldn't provision");
  expect(__getIssueComments("org-a", "repo-a", 7)).toEqual([]);
});

it("updates a dashboard on subsequent workflow runs", async () => {
  const [[orgA, [repoA]]] = createTestInstallationAccounts([
    "Organization",
    100,
    "org-a",
    ["repo-a"],
  ]);
  const [[appA, [appAInstallationA]]] = createTestApps([
    "App A",
    { issues: "write" },
    [[orgA, "selected"]],
  ]);

  const appRegistry = createTestAppRegistry(createTestRepoRegistry(), {
    app: appA,
    provisioner: true,
    installations: [[appAInstallationA, [repoA]]],
  });
  const { findProvisionerOctokit } = createTestOctokitFactory(appRegistry);
  const reconcileDashboards = createReconcileDashboards(findProvisionerOctokit);

  const secret = createTestProvisionAuthResult({
    request: createTestProvisionRequest({
      requester: createRepoRef("org-a", "repo-a"),
    }),
  });
  const [targetResult] = secret.results;

  const provisionResults = new Map<
    ProvisionAuthResult,
    Map<ProvisionAuthTargetResult, ProvisionResult>
  >([[secret, new Map([[targetResult, { type: "NO_TOKEN" }]])]]);

  const config: ProviderConfig = {
    dashboards: { enabled: true },
    permissions: { rules: [] },
    provision: { rules: { secrets: [] } },
  };

  const discovered: DiscoveredRequester[] = [
    {
      requester: createRepoRef("org-a", "repo-a"),
      configPath: ".github/ghalactic/provision-github-tokens.yml",
      configSha: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      config: {
        $schema: "",
        dashboard: { enabled: true },
        tokens: {},
        provision: { secrets: {} },
      },
    },
  ];

  await reconcileDashboards(
    testContext,
    config,
    discovered,
    [],
    new Map(),
    provisionResults,
  );
  await reconcileDashboards(
    {
      ...testContext,
      githubRunAttempt: "2",
      githubRunAttemptUrl:
        "https://github.example.com/actions/runs/123456789/attempts/2",
    },
    config,
    discovered,
    [],
    new Map(),
    provisionResults,
  );

  const issues = __getIssues("org-a", "repo-a");

  expect(__getOutput()).toMatchInlineSnapshot(`
    "::debug::Reconciling token dashboards
    ::debug::Found 0 open dashboards in org-a/repo-a
    ::debug::Created dashboard label in org-a/repo-a
    Created dashboard https://github.example.com/org-a/repo-a/issues/1
    ::debug::Reconciling token dashboards
    ::debug::Found 1 open dashboard in org-a/repo-a
    Updated dashboard https://github.example.com/org-a/repo-a/issues/1
    "
  `);
  expect(issues).toHaveLength(1);
  expect(issues[0].body).toContain("attempts/2");
});

it("closes all but the newest dashboard", async () => {
  const [[orgA, [repoA]]] = createTestInstallationAccounts([
    "Organization",
    100,
    "org-a",
    ["repo-a"],
  ]);
  const [[appA, [appAInstallationA]]] = createTestApps([
    "App A",
    { issues: "write" },
    [[orgA, "selected"]],
  ]);

  const appRegistry = createTestAppRegistry(createTestRepoRegistry(), {
    app: appA,
    provisioner: true,
    installations: [[appAInstallationA, [repoA]]],
  });
  const { findProvisionerOctokit } = createTestOctokitFactory(appRegistry);
  const reconcileDashboards = createReconcileDashboards(findProvisionerOctokit);

  const secret = createTestProvisionAuthResult({
    request: createTestProvisionRequest({
      requester: createRepoRef("org-a", "repo-a"),
    }),
  });
  const [targetResult] = secret.results;

  const provisionResults = new Map<
    ProvisionAuthResult,
    Map<ProvisionAuthTargetResult, ProvisionResult>
  >([[secret, new Map([[targetResult, { type: "NO_TOKEN" }]])]]);

  const config: ProviderConfig = {
    dashboards: { enabled: true },
    permissions: { rules: [] },
    provision: { rules: { secrets: [] } },
  };

  const discovered: DiscoveredRequester[] = [
    {
      requester: createRepoRef("org-a", "repo-a"),
      configPath: ".github/ghalactic/provision-github-tokens.yml",
      configSha: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      config: {
        $schema: "",
        dashboard: { enabled: true },
        tokens: {},
        provision: { secrets: {} },
      },
    },
  ];

  __setIssues(repoA.full_name, [
    createTestIssue(
      "org-a",
      "repo-a",
      5,
      "open",
      FAILURE_DASHBOARD_TITLE,
      null,
      [DASHBOARD_LABEL],
    ),
    createTestIssue(
      "org-a",
      "repo-a",
      8,
      "open",
      FAILURE_DASHBOARD_TITLE,
      null,
      [DASHBOARD_LABEL],
    ),
  ]);

  await reconcileDashboards(
    testContext,
    config,
    discovered,
    [],
    new Map(),
    provisionResults,
  );

  const issues = __getIssues("org-a", "repo-a");

  expect(__getOutput()).toMatchInlineSnapshot(`
    "::debug::Reconciling token dashboards
    ::debug::Found 2 open dashboards in org-a/repo-a
    Closed dashboard https://github.example.com/org-a/repo-a/issues/5
    Updated dashboard https://github.example.com/org-a/repo-a/issues/8
    "
  `);
  expect(issues).toHaveLength(2);
  expect(issues[0]).toMatchObject({ number: 5, state: "closed" });
  expect(issues[1]).toMatchObject({
    number: 8,
    state: "open",
    title: FAILURE_DASHBOARD_TITLE,
  });
  expect(__getIssueComments("org-a", "repo-a", 5)).toEqual([
    "Closing this dashboard because another dashboard already exists.",
  ]);
  expect(__getIssueComments("org-a", "repo-a", 8)).toEqual([]);
});

it("closes dashboards when nothing is failing", async () => {
  const [[orgA, [repoA]]] = createTestInstallationAccounts([
    "Organization",
    100,
    "org-a",
    ["repo-a"],
  ]);
  const [[appA, [appAInstallationA]]] = createTestApps([
    "App A",
    { issues: "write" },
    [[orgA, "selected"]],
  ]);

  const appRegistry = createTestAppRegistry(createTestRepoRegistry(), {
    app: appA,
    provisioner: true,
    installations: [[appAInstallationA, [repoA]]],
  });
  const { findProvisionerOctokit } = createTestOctokitFactory(appRegistry);
  const reconcileDashboards = createReconcileDashboards(findProvisionerOctokit);

  const config: ProviderConfig = {
    dashboards: { enabled: true },
    permissions: { rules: [] },
    provision: { rules: { secrets: [] } },
  };

  const discovered: DiscoveredRequester[] = [
    {
      requester: createRepoRef("org-a", "repo-a"),
      configPath: ".github/ghalactic/provision-github-tokens.yml",
      configSha: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      config: {
        $schema: "",
        dashboard: { enabled: true },
        tokens: {},
        provision: { secrets: {} },
      },
    },
  ];

  __setIssues(repoA.full_name, [
    createTestIssue(
      "org-a",
      "repo-a",
      5,
      "open",
      FAILURE_DASHBOARD_TITLE,
      null,
      [DASHBOARD_LABEL],
    ),
    createTestIssue(
      "org-a",
      "repo-a",
      8,
      "open",
      FAILURE_DASHBOARD_TITLE,
      null,
      [DASHBOARD_LABEL],
    ),
  ]);

  await reconcileDashboards(
    testContext,
    config,
    discovered,
    [],
    new Map(),
    new Map(),
  );

  const issues = __getIssues("org-a", "repo-a");

  expect(__getOutput()).toMatchInlineSnapshot(`
    "::debug::Reconciling token dashboards
    ::debug::Found 2 open dashboards in org-a/repo-a
    Closed dashboard https://github.example.com/org-a/repo-a/issues/5
    Closed dashboard https://github.example.com/org-a/repo-a/issues/8
    "
  `);
  expect(issues).toHaveLength(2);
  expect(issues[0]).toMatchObject({ number: 5, state: "closed" });
  expect(issues[1]).toMatchObject({ number: 8, state: "closed" });
  expect(__getIssueComments("org-a", "repo-a", 5)).toEqual([
    "Closing this dashboard because another dashboard already exists.",
  ]);
  expect(__getIssueComments("org-a", "repo-a", 8)).toEqual([
    "Closing this dashboard because all issues have been resolved.",
  ]);
});

it("closes dashboards when everything is provisioned", async () => {
  const [[orgA, [repoA]]] = createTestInstallationAccounts([
    "Organization",
    100,
    "org-a",
    ["repo-a"],
  ]);
  const [[appA, [appAInstallationA]]] = createTestApps([
    "App A",
    { issues: "write" },
    [[orgA, "selected"]],
  ]);

  const appRegistry = createTestAppRegistry(createTestRepoRegistry(), {
    app: appA,
    provisioner: true,
    installations: [[appAInstallationA, [repoA]]],
  });
  const { findProvisionerOctokit } = createTestOctokitFactory(appRegistry);
  const reconcileDashboards = createReconcileDashboards(findProvisionerOctokit);

  const secret = createTestProvisionAuthResult({
    request: createTestProvisionRequest({
      requester: createRepoRef("org-a", "repo-a"),
    }),
  });
  const [targetResult] = secret.results;

  const provisionResults = new Map<
    ProvisionAuthResult,
    Map<ProvisionAuthTargetResult, ProvisionResult>
  >([[secret, new Map([[targetResult, createTestProvisionedResult()]])]]);

  const config: ProviderConfig = {
    dashboards: { enabled: true },
    permissions: { rules: [] },
    provision: { rules: { secrets: [] } },
  };

  const discovered: DiscoveredRequester[] = [
    {
      requester: createRepoRef("org-a", "repo-a"),
      configPath: ".github/ghalactic/provision-github-tokens.yml",
      configSha: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      config: {
        $schema: "",
        dashboard: { enabled: true },
        tokens: {},
        provision: { secrets: {} },
      },
    },
  ];

  __setIssues(repoA.full_name, [
    createTestIssue(
      "org-a",
      "repo-a",
      7,
      "open",
      FAILURE_DASHBOARD_TITLE,
      "stale body",
      [DASHBOARD_LABEL],
    ),
  ]);

  await reconcileDashboards(
    testContext,
    config,
    discovered,
    [],
    new Map(),
    provisionResults,
  );

  const issues = __getIssues("org-a", "repo-a");

  expect(__getOutput()).toMatchInlineSnapshot(`
    "::debug::Reconciling token dashboards
    ::debug::Found 1 open dashboard in org-a/repo-a
    Closed dashboard https://github.example.com/org-a/repo-a/issues/7
    "
  `);
  expect(issues).toHaveLength(1);
  expect(issues[0]).toMatchObject({ number: 7, state: "closed" });
  expect(__getIssueComments("org-a", "repo-a", 7)).toEqual([
    "Closing this dashboard because all issues have been resolved.",
  ]);
});

it("creates a dashboard for an unresolved literal pattern when everything is provisioned", async () => {
  const [[orgA, [repoA]]] = createTestInstallationAccounts([
    "Organization",
    100,
    "org-a",
    ["repo-a"],
  ]);
  const [[appA, [appAInstallationA]]] = createTestApps([
    "App A",
    { issues: "write" },
    [[orgA, "selected"]],
  ]);

  const appRegistry = createTestAppRegistry(createTestRepoRegistry(), {
    app: appA,
    provisioner: true,
    installations: [[appAInstallationA, [repoA]]],
  });
  const { findProvisionerOctokit } = createTestOctokitFactory(appRegistry);
  const reconcileDashboards = createReconcileDashboards(findProvisionerOctokit);

  const secret = createTestProvisionAuthResult({
    request: createTestProvisionRequest({
      requester: createRepoRef("org-a", "repo-a"),
      unresolvedPatterns: [
        {
          scope: "repo",
          pattern: createGitHubPattern("org-a/missing"),
          isConfigIssue: true,
        },
      ],
    }),
  });
  const [targetResult] = secret.results;

  const provisionResults = new Map<
    ProvisionAuthResult,
    Map<ProvisionAuthTargetResult, ProvisionResult>
  >([[secret, new Map([[targetResult, createTestProvisionedResult()]])]]);

  const config: ProviderConfig = {
    dashboards: { enabled: true },
    permissions: { rules: [] },
    provision: { rules: { secrets: [] } },
  };

  const discovered: DiscoveredRequester[] = [
    {
      requester: createRepoRef("org-a", "repo-a"),
      configPath: ".github/ghalactic/provision-github-tokens.yml",
      configSha: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      config: {
        $schema: "",
        dashboard: { enabled: true },
        tokens: {},
        provision: { secrets: {} },
      },
    },
  ];

  await reconcileDashboards(
    testContext,
    config,
    discovered,
    [],
    new Map(),
    provisionResults,
  );

  expect(__getOutput()).toMatchInlineSnapshot(`
    "::debug::Reconciling token dashboards
    ::debug::Found 0 open dashboards in org-a/repo-a
    ::debug::Created dashboard label in org-a/repo-a
    Created dashboard https://github.example.com/org-a/repo-a/issues/1
    "
  `);
  expect(__getIssues("org-a", "repo-a")).toEqual([
    expect.objectContaining({
      state: "open",
      title: UNRESOLVED_PATTERN_DASHBOARD_TITLE,
      labels: [{ name: DASHBOARD_LABEL }],
    }),
  ]);
});

it("closes dashboards when the only unresolved patterns are wildcards", async () => {
  const [[orgA, [repoA]]] = createTestInstallationAccounts([
    "Organization",
    100,
    "org-a",
    ["repo-a"],
  ]);
  const [[appA, [appAInstallationA]]] = createTestApps([
    "App A",
    { issues: "write" },
    [[orgA, "selected"]],
  ]);

  const appRegistry = createTestAppRegistry(createTestRepoRegistry(), {
    app: appA,
    provisioner: true,
    installations: [[appAInstallationA, [repoA]]],
  });
  const { findProvisionerOctokit } = createTestOctokitFactory(appRegistry);
  const reconcileDashboards = createReconcileDashboards(findProvisionerOctokit);

  const secret = createTestProvisionAuthResult({
    request: createTestProvisionRequest({
      requester: createRepoRef("org-a", "repo-a"),
      unresolvedPatterns: [
        {
          scope: "repo",
          pattern: createGitHubPattern("org-a/missing-*"),
          isConfigIssue: false,
        },
      ],
    }),
  });
  const [targetResult] = secret.results;

  const provisionResults = new Map<
    ProvisionAuthResult,
    Map<ProvisionAuthTargetResult, ProvisionResult>
  >([[secret, new Map([[targetResult, createTestProvisionedResult()]])]]);

  const config: ProviderConfig = {
    dashboards: { enabled: true },
    permissions: { rules: [] },
    provision: { rules: { secrets: [] } },
  };

  const discovered: DiscoveredRequester[] = [
    {
      requester: createRepoRef("org-a", "repo-a"),
      configPath: ".github/ghalactic/provision-github-tokens.yml",
      configSha: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      config: {
        $schema: "",
        dashboard: { enabled: true },
        tokens: {},
        provision: { secrets: {} },
      },
    },
  ];

  __setIssues(repoA.full_name, [
    createTestIssue(
      "org-a",
      "repo-a",
      7,
      "open",
      FAILURE_DASHBOARD_TITLE,
      "stale body",
      [DASHBOARD_LABEL],
    ),
  ]);

  await reconcileDashboards(
    testContext,
    config,
    discovered,
    [],
    new Map(),
    provisionResults,
  );

  const issues = __getIssues("org-a", "repo-a");

  expect(__getOutput()).toMatchInlineSnapshot(`
    "::debug::Reconciling token dashboards
    ::debug::Found 1 open dashboard in org-a/repo-a
    Closed dashboard https://github.example.com/org-a/repo-a/issues/7
    "
  `);
  expect(issues).toHaveLength(1);
  expect(issues[0]).toMatchObject({ number: 7, state: "closed" });
  expect(__getIssueComments("org-a", "repo-a", 7)).toEqual([
    "Closing this dashboard because all issues have been resolved.",
  ]);
});

it("keeps the existing failure dashboard when a wildcard-only declaration has no targets", async () => {
  // The wildcard record is informational, but the declaration still resolves to
  // no targets, so the pre-existing missing-target failure stands.
  const [[orgA, [repoA]]] = createTestInstallationAccounts([
    "Organization",
    100,
    "org-a",
    ["repo-a"],
  ]);
  const [[appA, [appAInstallationA]]] = createTestApps([
    "App A",
    { issues: "write" },
    [[orgA, "selected"]],
  ]);

  const appRegistry = createTestAppRegistry(createTestRepoRegistry(), {
    app: appA,
    provisioner: true,
    installations: [[appAInstallationA, [repoA]]],
  });
  const { findProvisionerOctokit } = createTestOctokitFactory(appRegistry);
  const reconcileDashboards = createReconcileDashboards(findProvisionerOctokit);

  const secret = createTestProvisionAuthResult({
    request: createTestProvisionRequest({
      requester: createRepoRef("org-a", "repo-a"),
      to: [],
      unresolvedPatterns: [
        {
          scope: "repo",
          pattern: createGitHubPattern("org-a/missing-*"),
          isConfigIssue: false,
        },
      ],
    }),
    results: [],
    isMissingTargets: true,
  });

  const provisionResults = new Map<
    ProvisionAuthResult,
    Map<ProvisionAuthTargetResult, ProvisionResult>
  >([[secret, new Map()]]);

  const config: ProviderConfig = {
    dashboards: { enabled: true },
    permissions: { rules: [] },
    provision: { rules: { secrets: [] } },
  };

  const discovered: DiscoveredRequester[] = [
    {
      requester: createRepoRef("org-a", "repo-a"),
      configPath: ".github/ghalactic/provision-github-tokens.yml",
      configSha: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      config: {
        $schema: "",
        dashboard: { enabled: true },
        tokens: {},
        provision: { secrets: {} },
      },
    },
  ];

  await reconcileDashboards(
    testContext,
    config,
    discovered,
    [],
    new Map(),
    provisionResults,
  );

  expect(__getOutput()).toMatchInlineSnapshot(`
    "::debug::Reconciling token dashboards
    ::debug::Found 0 open dashboards in org-a/repo-a
    ::debug::Created dashboard label in org-a/repo-a
    Created dashboard https://github.example.com/org-a/repo-a/issues/1
    "
  `);
  expect(__getIssues("org-a", "repo-a")).toEqual([
    expect.objectContaining({
      state: "open",
      title: FAILURE_DASHBOARD_TITLE,
      labels: [{ name: DASHBOARD_LABEL }],
    }),
  ]);
});

it("closes dashboards when they're disabled by the provider", async () => {
  const [[orgA, [repoA]]] = createTestInstallationAccounts([
    "Organization",
    100,
    "org-a",
    ["repo-a"],
  ]);
  const [[appA, [appAInstallationA]]] = createTestApps([
    "App A",
    { issues: "write" },
    [[orgA, "selected"]],
  ]);

  const appRegistry = createTestAppRegistry(createTestRepoRegistry(), {
    app: appA,
    provisioner: true,
    installations: [[appAInstallationA, [repoA]]],
  });
  const { findProvisionerOctokit } = createTestOctokitFactory(appRegistry);
  const reconcileDashboards = createReconcileDashboards(findProvisionerOctokit);

  const secret = createTestProvisionAuthResult({
    request: createTestProvisionRequest({
      requester: createRepoRef("org-a", "repo-a"),
    }),
  });
  const [targetResult] = secret.results;

  const provisionResults = new Map<
    ProvisionAuthResult,
    Map<ProvisionAuthTargetResult, ProvisionResult>
  >([[secret, new Map([[targetResult, { type: "NO_TOKEN" }]])]]);

  const config: ProviderConfig = {
    dashboards: { enabled: false },
    permissions: { rules: [] },
    provision: { rules: { secrets: [] } },
  };

  const discovered: DiscoveredRequester[] = [
    {
      requester: createRepoRef("org-a", "repo-a"),
      configPath: ".github/ghalactic/provision-github-tokens.yml",
      configSha: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      config: {
        $schema: "",
        dashboard: { enabled: true },
        tokens: {},
        provision: { secrets: {} },
      },
    },
  ];

  __setIssues(repoA.full_name, [
    createTestIssue(
      "org-a",
      "repo-a",
      7,
      "open",
      FAILURE_DASHBOARD_TITLE,
      "stale body",
      [DASHBOARD_LABEL],
    ),
  ]);

  await reconcileDashboards(
    testContext,
    config,
    discovered,
    [],
    new Map(),
    provisionResults,
  );

  const issues = __getIssues("org-a", "repo-a");

  expect(__getOutput()).toMatchInlineSnapshot(`
    "::debug::Reconciling token dashboards
    ::debug::Found 1 open dashboard in org-a/repo-a
    Closed dashboard https://github.example.com/org-a/repo-a/issues/7
    "
  `);
  expect(issues).toHaveLength(1);
  expect(issues[0]).toMatchObject({ number: 7, state: "closed" });
  expect(__getIssueComments("org-a", "repo-a", 7)).toEqual([
    "Closing this dashboard because the provider disabled them.",
  ]);
});

it("closes dashboards when they're disabled by the requester", async () => {
  const [[orgA, [repoA]]] = createTestInstallationAccounts([
    "Organization",
    100,
    "org-a",
    ["repo-a"],
  ]);
  const [[appA, [appAInstallationA]]] = createTestApps([
    "App A",
    { issues: "write" },
    [[orgA, "selected"]],
  ]);

  const appRegistry = createTestAppRegistry(createTestRepoRegistry(), {
    app: appA,
    provisioner: true,
    installations: [[appAInstallationA, [repoA]]],
  });
  const { findProvisionerOctokit } = createTestOctokitFactory(appRegistry);
  const reconcileDashboards = createReconcileDashboards(findProvisionerOctokit);

  const secret = createTestProvisionAuthResult({
    request: createTestProvisionRequest({
      requester: createRepoRef("org-a", "repo-a"),
    }),
  });
  const [targetResult] = secret.results;

  const provisionResults = new Map<
    ProvisionAuthResult,
    Map<ProvisionAuthTargetResult, ProvisionResult>
  >([[secret, new Map([[targetResult, { type: "NO_TOKEN" }]])]]);

  const config: ProviderConfig = {
    dashboards: { enabled: true },
    permissions: { rules: [] },
    provision: { rules: { secrets: [] } },
  };

  const discovered: DiscoveredRequester[] = [
    {
      requester: createRepoRef("org-a", "repo-a"),
      configPath: ".github/ghalactic/provision-github-tokens.yml",
      configSha: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      config: {
        $schema: "",
        dashboard: { enabled: false },
        tokens: {},
        provision: { secrets: {} },
      },
    },
  ];

  __setIssues(repoA.full_name, [
    createTestIssue(
      "org-a",
      "repo-a",
      7,
      "open",
      FAILURE_DASHBOARD_TITLE,
      "stale body",
      [DASHBOARD_LABEL],
    ),
  ]);

  await reconcileDashboards(
    testContext,
    config,
    discovered,
    [],
    new Map(),
    provisionResults,
  );

  const issues = __getIssues("org-a", "repo-a");

  expect(__getOutput()).toMatchInlineSnapshot(`
    "::debug::Reconciling token dashboards
    ::debug::Found 1 open dashboard in org-a/repo-a
    Closed dashboard https://github.example.com/org-a/repo-a/issues/7
    "
  `);
  expect(issues).toHaveLength(1);
  expect(issues[0]).toMatchObject({ number: 7, state: "closed" });
  expect(__getIssueComments("org-a", "repo-a", 7)).toEqual([
    "Closing this dashboard because this repo disabled them.",
  ]);
});

it("doesn't create a dashboard when nothing is failing", async () => {
  const [[orgA, [repoA]]] = createTestInstallationAccounts([
    "Organization",
    100,
    "org-a",
    ["repo-a"],
  ]);
  const [[appA, [appAInstallationA]]] = createTestApps([
    "App A",
    { issues: "write" },
    [[orgA, "selected"]],
  ]);

  const appRegistry = createTestAppRegistry(createTestRepoRegistry(), {
    app: appA,
    provisioner: true,
    installations: [[appAInstallationA, [repoA]]],
  });
  const { findProvisionerOctokit } = createTestOctokitFactory(appRegistry);
  const reconcileDashboards = createReconcileDashboards(findProvisionerOctokit);

  const config: ProviderConfig = {
    dashboards: { enabled: true },
    permissions: { rules: [] },
    provision: { rules: { secrets: [] } },
  };

  const discovered: DiscoveredRequester[] = [
    {
      requester: createRepoRef("org-a", "repo-a"),
      configPath: ".github/ghalactic/provision-github-tokens.yml",
      configSha: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      config: {
        $schema: "",
        dashboard: { enabled: true },
        tokens: {},
        provision: { secrets: {} },
      },
    },
  ];

  await reconcileDashboards(
    testContext,
    config,
    discovered,
    [],
    new Map(),
    new Map(),
  );

  expect(__getOutput()).toMatchInlineSnapshot(`
    "::debug::Reconciling token dashboards
    ::debug::Found 0 open dashboards in org-a/repo-a
    "
  `);
  expect(__getRepoIssueLabels("org-a/repo-a")).toEqual([]);
  expect(__getIssues("org-a", "repo-a")).toEqual([]);
  expect(__getIssueComments("org-a", "repo-a", 7)).toEqual([]);
});

it("doesn't create a dashboard when they're disabled", async () => {
  const [[orgA, [repoA]]] = createTestInstallationAccounts([
    "Organization",
    100,
    "org-a",
    ["repo-a"],
  ]);
  const [[appA, [appAInstallationA]]] = createTestApps([
    "App A",
    { issues: "write" },
    [[orgA, "selected"]],
  ]);

  const appRegistry = createTestAppRegistry(createTestRepoRegistry(), {
    app: appA,
    provisioner: true,
    installations: [[appAInstallationA, [repoA]]],
  });
  const { findProvisionerOctokit } = createTestOctokitFactory(appRegistry);
  const reconcileDashboards = createReconcileDashboards(findProvisionerOctokit);

  const secret = createTestProvisionAuthResult({
    request: createTestProvisionRequest({
      requester: createRepoRef("org-a", "repo-a"),
    }),
  });
  const [targetResult] = secret.results;

  const provisionResults = new Map<
    ProvisionAuthResult,
    Map<ProvisionAuthTargetResult, ProvisionResult>
  >([[secret, new Map([[targetResult, { type: "NO_TOKEN" }]])]]);

  const config: ProviderConfig = {
    dashboards: { enabled: false },
    permissions: { rules: [] },
    provision: { rules: { secrets: [] } },
  };

  const discovered: DiscoveredRequester[] = [
    {
      requester: createRepoRef("org-a", "repo-a"),
      configPath: ".github/ghalactic/provision-github-tokens.yml",
      configSha: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      config: {
        $schema: "",
        dashboard: { enabled: true },
        tokens: {},
        provision: { secrets: {} },
      },
    },
  ];

  await reconcileDashboards(
    testContext,
    config,
    discovered,
    [],
    new Map(),
    provisionResults,
  );

  expect(__getOutput()).toMatchInlineSnapshot(`
    "::debug::Reconciling token dashboards
    ::debug::Found 0 open dashboards in org-a/repo-a
    ::debug::No open dashboard in org-a/repo-a
    "
  `);
  expect(__getIssues("org-a", "repo-a")).toEqual([]);
  expect(__getIssueComments("org-a", "repo-a", 7)).toEqual([]);
});

it("reuses the existing label when creating dashboards", async () => {
  const [[orgA, [repoA]]] = createTestInstallationAccounts([
    "Organization",
    100,
    "org-a",
    ["repo-a"],
  ]);
  const [[appA, [appAInstallationA]]] = createTestApps([
    "App A",
    { issues: "write" },
    [[orgA, "selected"]],
  ]);

  const appRegistry = createTestAppRegistry(createTestRepoRegistry(), {
    app: appA,
    provisioner: true,
    installations: [[appAInstallationA, [repoA]]],
  });
  const { findProvisionerOctokit } = createTestOctokitFactory(appRegistry);
  const reconcileDashboards = createReconcileDashboards(findProvisionerOctokit);

  const secret = createTestProvisionAuthResult({
    request: createTestProvisionRequest({
      requester: createRepoRef("org-a", "repo-a"),
    }),
  });
  const [targetResult] = secret.results;

  const provisionResults = new Map<
    ProvisionAuthResult,
    Map<ProvisionAuthTargetResult, ProvisionResult>
  >([[secret, new Map([[targetResult, { type: "NO_TOKEN" }]])]]);

  const config: ProviderConfig = {
    dashboards: { enabled: true },
    permissions: { rules: [] },
    provision: { rules: { secrets: [] } },
  };

  const discovered: DiscoveredRequester[] = [
    {
      requester: createRepoRef("org-a", "repo-a"),
      configPath: ".github/ghalactic/provision-github-tokens.yml",
      configSha: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      config: {
        $schema: "",
        dashboard: { enabled: true },
        tokens: {},
        provision: { secrets: {} },
      },
    },
  ];

  __setRepoIssueLabels(repoA.full_name, [DASHBOARD_LABEL]);

  await reconcileDashboards(
    testContext,
    config,
    discovered,
    [],
    new Map(),
    provisionResults,
  );

  expect(__getOutput()).toMatchInlineSnapshot(`
    "::debug::Reconciling token dashboards
    ::debug::Found 0 open dashboards in org-a/repo-a
    ::debug::Dashboard label already exists in org-a/repo-a
    Created dashboard https://github.example.com/org-a/repo-a/issues/1
    "
  `);
  expect(__getRepoIssueLabels("org-a/repo-a")).toEqual([DASHBOARD_LABEL]);
  expect(__getIssues("org-a", "repo-a")).toHaveLength(1);
});

it("ignores provisioned secrets from other repos", async () => {
  const [[orgA, [repoA]]] = createTestInstallationAccounts([
    "Organization",
    100,
    "org-a",
    ["repo-a"],
  ]);
  const [[appA, [appAInstallationA]]] = createTestApps([
    "App A",
    { issues: "write" },
    [[orgA, "selected"]],
  ]);

  const appRegistry = createTestAppRegistry(createTestRepoRegistry(), {
    app: appA,
    provisioner: true,
    installations: [[appAInstallationA, [repoA]]],
  });
  const { findProvisionerOctokit } = createTestOctokitFactory(appRegistry);
  const reconcileDashboards = createReconcileDashboards(findProvisionerOctokit);

  const secretA = createTestProvisionAuthResult({
    request: createTestProvisionRequest({
      requester: createRepoRef("org-a", "repo-a"),
      name: "SECRET_A",
    }),
  });
  const [targetResultA] = secretA.results;

  const secretB = createTestProvisionAuthResult({
    request: createTestProvisionRequest({
      requester: createRepoRef("org-b", "repo-b"),
      name: "SECRET_B",
    }),
  });
  const [targetResultB] = secretB.results;

  const provisionResults = new Map<
    ProvisionAuthResult,
    Map<ProvisionAuthTargetResult, ProvisionResult>
  >([
    [secretA, new Map([[targetResultA, { type: "NO_TOKEN" }]])],
    [secretB, new Map([[targetResultB, { type: "NO_TOKEN" }]])],
  ]);

  const config: ProviderConfig = {
    dashboards: { enabled: true },
    permissions: { rules: [] },
    provision: { rules: { secrets: [] } },
  };

  const discovered: DiscoveredRequester[] = [
    {
      requester: createRepoRef("org-a", "repo-a"),
      configPath: ".github/ghalactic/provision-github-tokens.yml",
      configSha: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      config: {
        $schema: "",
        dashboard: { enabled: true },
        tokens: {},
        provision: { secrets: {} },
      },
    },
  ];

  await reconcileDashboards(
    testContext,
    config,
    discovered,
    [],
    new Map(),
    provisionResults,
  );

  const issues = __getIssues("org-a", "repo-a");

  expect(__getOutput()).toMatchInlineSnapshot(`
    "::debug::Reconciling token dashboards
    ::debug::Found 0 open dashboards in org-a/repo-a
    ::debug::Created dashboard label in org-a/repo-a
    Created dashboard https://github.example.com/org-a/repo-a/issues/1
    "
  `);
  expect(issues).toHaveLength(1);
  expect(issues[0].body).toContain("SECRET_A");
  expect(issues[0].body).not.toContain("SECRET_B");
});

it("ignores open issues without the dashboard label", async () => {
  const [[orgA, [repoA]]] = createTestInstallationAccounts([
    "Organization",
    100,
    "org-a",
    ["repo-a"],
  ]);
  const [[appA, [appAInstallationA]]] = createTestApps([
    "App A",
    { issues: "write" },
    [[orgA, "selected"]],
  ]);

  const appRegistry = createTestAppRegistry(createTestRepoRegistry(), {
    app: appA,
    provisioner: true,
    installations: [[appAInstallationA, [repoA]]],
  });
  const { findProvisionerOctokit } = createTestOctokitFactory(appRegistry);
  const reconcileDashboards = createReconcileDashboards(findProvisionerOctokit);

  const secret = createTestProvisionAuthResult({
    request: createTestProvisionRequest({
      requester: createRepoRef("org-a", "repo-a"),
    }),
  });
  const [targetResult] = secret.results;

  const provisionResults = new Map<
    ProvisionAuthResult,
    Map<ProvisionAuthTargetResult, ProvisionResult>
  >([[secret, new Map([[targetResult, { type: "NO_TOKEN" }]])]]);

  const config: ProviderConfig = {
    dashboards: { enabled: true },
    permissions: { rules: [] },
    provision: { rules: { secrets: [] } },
  };

  const discovered: DiscoveredRequester[] = [
    {
      requester: createRepoRef("org-a", "repo-a"),
      configPath: ".github/ghalactic/provision-github-tokens.yml",
      configSha: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      config: {
        $schema: "",
        dashboard: { enabled: true },
        tokens: {},
        provision: { secrets: {} },
      },
    },
  ];

  __setIssues(repoA.full_name, [
    createTestIssue(
      "org-a",
      "repo-a",
      1,
      "closed",
      FAILURE_DASHBOARD_TITLE,
      "old",
      [DASHBOARD_LABEL],
    ),
    createTestIssue("org-a", "repo-a", 2, "open", "Some other issue", "body", [
      "bug",
    ]),
  ]);

  await reconcileDashboards(
    testContext,
    config,
    discovered,
    [],
    new Map(),
    provisionResults,
  );

  const issues = __getIssues("org-a", "repo-a");

  expect(__getOutput()).toMatchInlineSnapshot(`
    "::debug::Reconciling token dashboards
    ::debug::Found 0 open dashboards in org-a/repo-a
    ::debug::Created dashboard label in org-a/repo-a
    Created dashboard https://github.example.com/org-a/repo-a/issues/3
    "
  `);
  expect(issues).toHaveLength(3);
  expect(issues[0]).toMatchObject({ number: 1, state: "closed" });
  expect(issues[1]).toMatchObject({
    number: 2,
    state: "open",
    title: "Some other issue",
    labels: [{ name: "bug" }],
  });
  expect(issues[2]).toMatchObject({
    state: "open",
    title: FAILURE_DASHBOARD_TITLE,
    labels: [{ name: DASHBOARD_LABEL }],
  });
});

it("reconciles each requester independently", async () => {
  const [[orgA, [repoA, repoB]]] = createTestInstallationAccounts([
    "Organization",
    100,
    "org-a",
    ["repo-a", "repo-b"],
  ]);
  const [[appA, [appAInstallationA]]] = createTestApps([
    "App A",
    { issues: "write" },
    [[orgA, "selected"]],
  ]);

  const appRegistry = createTestAppRegistry(createTestRepoRegistry(), {
    app: appA,
    provisioner: true,
    installations: [[appAInstallationA, [repoA, repoB]]],
  });
  const { findProvisionerOctokit } = createTestOctokitFactory(appRegistry);
  const reconcileDashboards = createReconcileDashboards(findProvisionerOctokit);

  const secret = createTestProvisionAuthResult({
    request: createTestProvisionRequest({
      requester: createRepoRef("org-a", "repo-a"),
    }),
  });
  const [targetResult] = secret.results;

  const provisionResults = new Map<
    ProvisionAuthResult,
    Map<ProvisionAuthTargetResult, ProvisionResult>
  >([[secret, new Map([[targetResult, { type: "NO_TOKEN" }]])]]);

  const config: ProviderConfig = {
    dashboards: { enabled: true },
    permissions: { rules: [] },
    provision: { rules: { secrets: [] } },
  };

  const discovered: DiscoveredRequester[] = [
    {
      requester: createRepoRef("org-a", "repo-a"),
      configPath: ".github/ghalactic/provision-github-tokens.yml",
      configSha: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      config: {
        $schema: "",
        dashboard: { enabled: true },
        tokens: {},
        provision: { secrets: {} },
      },
    },
    {
      requester: createRepoRef("org-a", "repo-b"),
      configPath: ".github/ghalactic/provision-github-tokens.yml",
      configSha: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      config: {
        $schema: "",
        dashboard: { enabled: true },
        tokens: {},
        provision: { secrets: {} },
      },
    },
  ];

  await reconcileDashboards(
    testContext,
    config,
    discovered,
    [],
    new Map(),
    provisionResults,
  );

  expect(__getOutput()).toMatchInlineSnapshot(`
    "::debug::Reconciling token dashboards
    ::debug::Found 0 open dashboards in org-a/repo-a
    ::debug::Created dashboard label in org-a/repo-a
    Created dashboard https://github.example.com/org-a/repo-a/issues/1
    ::debug::Found 0 open dashboards in org-a/repo-b
    "
  `);
  expect(__getIssues("org-a", "repo-a")).toHaveLength(1);
  expect(__getIssues("org-a", "repo-b")).toEqual([]);
});

it("warns when listing open issues fails", async () => {
  const [[orgA, [repoA]]] = createTestInstallationAccounts([
    "Organization",
    100,
    "org-a",
    ["repo-a"],
  ]);
  const [[appA, [appAInstallationA]]] = createTestApps([
    "App A",
    { issues: "write" },
    [[orgA, "selected"]],
  ]);

  const appRegistry = createTestAppRegistry(createTestRepoRegistry(), {
    app: appA,
    provisioner: true,
    installations: [[appAInstallationA, [repoA]]],
  });
  const { findProvisionerOctokit } = createTestOctokitFactory(appRegistry);
  const reconcileDashboards = createReconcileDashboards(findProvisionerOctokit);

  const secret = createTestProvisionAuthResult({
    request: createTestProvisionRequest({
      requester: createRepoRef("org-a", "repo-a"),
    }),
  });
  const [targetResult] = secret.results;

  const provisionResults = new Map<
    ProvisionAuthResult,
    Map<ProvisionAuthTargetResult, ProvisionResult>
  >([[secret, new Map([[targetResult, { type: "NO_TOKEN" }]])]]);

  const config: ProviderConfig = {
    dashboards: { enabled: true },
    permissions: { rules: [] },
    provision: { rules: { secrets: [] } },
  };

  const discovered: DiscoveredRequester[] = [
    {
      requester: createRepoRef("org-a", "repo-a"),
      configPath: ".github/ghalactic/provision-github-tokens.yml",
      configSha: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      config: {
        $schema: "",
        dashboard: { enabled: true },
        tokens: {},
        provision: { secrets: {} },
      },
    },
  ];

  __setErrors("issues.listForRepo", [new TestRequestError(410)]);

  await reconcileDashboards(
    testContext,
    config,
    discovered,
    [],
    new Map(),
    provisionResults,
  );

  expect(__getOutput()).toMatchInlineSnapshot(`
    "::debug::Reconciling token dashboards
    ::debug::Provisioner app 947161494 installation 4101978852 couldn't reconcile dashboard for org-a/repo-a: HTTP 410
    ::warning::Provisioner couldn't reconcile dashboard for org-a/repo-a: HTTP 410
    ::error::Failed to reconcile dashboard for org-a/repo-a
    "
  `);
  expect(__getIssues("org-a", "repo-a")).toEqual([]);
});

it("warns when failing to create the dashboard label", async () => {
  const [[orgA, [repoA]]] = createTestInstallationAccounts([
    "Organization",
    100,
    "org-a",
    ["repo-a"],
  ]);
  const [[appA, [appAInstallationA]]] = createTestApps([
    "App A",
    { issues: "write" },
    [[orgA, "selected"]],
  ]);

  const appRegistry = createTestAppRegistry(createTestRepoRegistry(), {
    app: appA,
    provisioner: true,
    installations: [[appAInstallationA, [repoA]]],
  });
  const { findProvisionerOctokit } = createTestOctokitFactory(appRegistry);
  const reconcileDashboards = createReconcileDashboards(findProvisionerOctokit);

  const secret = createTestProvisionAuthResult({
    request: createTestProvisionRequest({
      requester: createRepoRef("org-a", "repo-a"),
    }),
  });
  const [targetResult] = secret.results;

  const provisionResults = new Map<
    ProvisionAuthResult,
    Map<ProvisionAuthTargetResult, ProvisionResult>
  >([[secret, new Map([[targetResult, { type: "NO_TOKEN" }]])]]);

  const config: ProviderConfig = {
    dashboards: { enabled: true },
    permissions: { rules: [] },
    provision: { rules: { secrets: [] } },
  };

  const discovered: DiscoveredRequester[] = [
    {
      requester: createRepoRef("org-a", "repo-a"),
      configPath: ".github/ghalactic/provision-github-tokens.yml",
      configSha: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      config: {
        $schema: "",
        dashboard: { enabled: true },
        tokens: {},
        provision: { secrets: {} },
      },
    },
  ];

  __setErrors("issues.createLabel", [new TestRequestError(422)]);

  await reconcileDashboards(
    testContext,
    config,
    discovered,
    [],
    new Map(),
    provisionResults,
  );

  expect(__getOutput()).toMatchInlineSnapshot(`
    "::debug::Reconciling token dashboards
    ::debug::Found 0 open dashboards in org-a/repo-a
    ::debug::Provisioner app 947161494 installation 4101978852 couldn't reconcile dashboard for org-a/repo-a: Unable to create token dashboard label
    ::warning::Provisioner couldn't reconcile dashboard for org-a/repo-a: Unable to create token dashboard label
    ::error::Failed to reconcile dashboard for org-a/repo-a
    "
  `);
  expect(__getIssues("org-a", "repo-a")).toEqual([]);
});

it("fails over when listing dashboards fails", async () => {
  const [[orgA, [repoA]]] = createTestInstallationAccounts([
    "Organization",
    100,
    "org-a",
    ["repo-a"],
  ]);
  const [[appA, [appAInstallationA]], [appB, [appBInstallationA]]] =
    createTestApps(
      ["App A", { issues: "write" }, [[orgA, "selected"]]],
      ["App B", { issues: "write" }, [[orgA, "selected"]]],
    );

  const appRegistry = createTestAppRegistry(
    createTestRepoRegistry(),
    {
      app: appA,
      provisioner: true,
      installations: [[appAInstallationA, [repoA]]],
    },
    {
      app: appB,
      provisioner: true,
      installations: [[appBInstallationA, [repoA]]],
    },
  );
  const { findProvisionerOctokit } = createTestOctokitFactory(appRegistry);
  const reconcileDashboards = createReconcileDashboards(findProvisionerOctokit);

  const secret = createTestProvisionAuthResult({
    request: createTestProvisionRequest({
      requester: createRepoRef("org-a", "repo-a"),
    }),
  });
  const [targetResult] = secret.results;

  const provisionResults = new Map<
    ProvisionAuthResult,
    Map<ProvisionAuthTargetResult, ProvisionResult>
  >([[secret, new Map([[targetResult, { type: "NO_TOKEN" }]])]]);

  const config: ProviderConfig = {
    dashboards: { enabled: true },
    permissions: { rules: [] },
    provision: { rules: { secrets: [] } },
  };

  const discovered: DiscoveredRequester[] = [
    {
      requester: createRepoRef("org-a", "repo-a"),
      configPath: ".github/ghalactic/provision-github-tokens.yml",
      configSha: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      config: {
        $schema: "",
        dashboard: { enabled: true },
        tokens: {},
        provision: { secrets: {} },
      },
    },
  ];

  __setErrors("issues.listForRepo", [
    new TestRequestError(403, { message: "Resource not accessible" }),
  ]);

  await reconcileDashboards(
    testContext,
    config,
    discovered,
    [],
    new Map(),
    provisionResults,
  );

  expect(__getOutput()).toMatchInlineSnapshot(`
    "::debug::Reconciling token dashboards
    ::debug::Provisioner app 571481606 installation 3349170939 couldn't reconcile dashboard for org-a/repo-a: Forbidden
    ::warning::Provisioner couldn't reconcile dashboard for org-a/repo-a: Forbidden
    ::debug::Found 0 open dashboards in org-a/repo-a
    ::debug::Created dashboard label in org-a/repo-a
    Created dashboard https://github.example.com/org-a/repo-a/issues/1
    "
  `);
  expect(__getIssues("org-a", "repo-a")).toHaveLength(1);
});

it("fails over when creating a dashboard fails", async () => {
  const [[orgA, [repoA]]] = createTestInstallationAccounts([
    "Organization",
    100,
    "org-a",
    ["repo-a"],
  ]);
  const [[appA, [appAInstallationA]], [appB, [appBInstallationA]]] =
    createTestApps(
      ["App A", { issues: "write" }, [[orgA, "selected"]]],
      ["App B", { issues: "write" }, [[orgA, "selected"]]],
    );

  const appRegistry = createTestAppRegistry(
    createTestRepoRegistry(),
    {
      app: appA,
      provisioner: true,
      installations: [[appAInstallationA, [repoA]]],
    },
    {
      app: appB,
      provisioner: true,
      installations: [[appBInstallationA, [repoA]]],
    },
  );
  const { findProvisionerOctokit } = createTestOctokitFactory(appRegistry);
  const reconcileDashboards = createReconcileDashboards(findProvisionerOctokit);

  const secret = createTestProvisionAuthResult({
    request: createTestProvisionRequest({
      requester: createRepoRef("org-a", "repo-a"),
    }),
  });
  const [targetResult] = secret.results;

  const provisionResults = new Map<
    ProvisionAuthResult,
    Map<ProvisionAuthTargetResult, ProvisionResult>
  >([[secret, new Map([[targetResult, { type: "NO_TOKEN" }]])]]);

  const config: ProviderConfig = {
    dashboards: { enabled: true },
    permissions: { rules: [] },
    provision: { rules: { secrets: [] } },
  };

  const discovered: DiscoveredRequester[] = [
    {
      requester: createRepoRef("org-a", "repo-a"),
      configPath: ".github/ghalactic/provision-github-tokens.yml",
      configSha: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      config: {
        $schema: "",
        dashboard: { enabled: true },
        tokens: {},
        provision: { secrets: {} },
      },
    },
  ];

  __setErrors("issues.create", [
    new TestRequestError(403, { message: "Resource not accessible" }),
  ]);

  await reconcileDashboards(
    testContext,
    config,
    discovered,
    [],
    new Map(),
    provisionResults,
  );

  expect(__getOutput()).toMatchInlineSnapshot(`
    "::debug::Reconciling token dashboards
    ::debug::Found 0 open dashboards in org-a/repo-a
    ::debug::Created dashboard label in org-a/repo-a
    ::debug::Provisioner app 571481606 installation 3349170939 couldn't reconcile dashboard for org-a/repo-a: Forbidden
    ::warning::Provisioner couldn't reconcile dashboard for org-a/repo-a: Forbidden
    ::debug::Found 0 open dashboards in org-a/repo-a
    ::debug::Dashboard label already exists in org-a/repo-a
    Created dashboard https://github.example.com/org-a/repo-a/issues/1
    "
  `);
  expect(__getIssues("org-a", "repo-a")).toHaveLength(1);
});

it("logs when every provisioner fails", async () => {
  const [[orgA, [repoA]]] = createTestInstallationAccounts([
    "Organization",
    100,
    "org-a",
    ["repo-a"],
  ]);
  const [[appA, [appAInstallationA]], [appB, [appBInstallationA]]] =
    createTestApps(
      ["App A", { issues: "write" }, [[orgA, "selected"]]],
      ["App B", { issues: "write" }, [[orgA, "selected"]]],
    );

  const appRegistry = createTestAppRegistry(
    createTestRepoRegistry(),
    {
      app: appA,
      provisioner: true,
      installations: [[appAInstallationA, [repoA]]],
    },
    {
      app: appB,
      provisioner: true,
      installations: [[appBInstallationA, [repoA]]],
    },
  );
  const { findProvisionerOctokit } = createTestOctokitFactory(appRegistry);
  const reconcileDashboards = createReconcileDashboards(findProvisionerOctokit);

  const secret = createTestProvisionAuthResult({
    request: createTestProvisionRequest({
      requester: createRepoRef("org-a", "repo-a"),
    }),
  });
  const [targetResult] = secret.results;

  const provisionResults = new Map<
    ProvisionAuthResult,
    Map<ProvisionAuthTargetResult, ProvisionResult>
  >([[secret, new Map([[targetResult, { type: "NO_TOKEN" }]])]]);

  const config: ProviderConfig = {
    dashboards: { enabled: true },
    permissions: { rules: [] },
    provision: { rules: { secrets: [] } },
  };

  const discovered: DiscoveredRequester[] = [
    {
      requester: createRepoRef("org-a", "repo-a"),
      configPath: ".github/ghalactic/provision-github-tokens.yml",
      configSha: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      config: {
        $schema: "",
        dashboard: { enabled: true },
        tokens: {},
        provision: { secrets: {} },
      },
    },
  ];

  __setErrors("issues.listForRepo", [
    new TestRequestError(403, { message: "Resource not accessible" }),
    new Error("boom"),
  ]);

  await reconcileDashboards(
    testContext,
    config,
    discovered,
    [],
    new Map(),
    provisionResults,
  );

  expect(__getOutput()).toMatchInlineSnapshot(`
    "::debug::Reconciling token dashboards
    ::debug::Provisioner app 571481606 installation 3349170939 couldn't reconcile dashboard for org-a/repo-a: Forbidden
    ::warning::Provisioner couldn't reconcile dashboard for org-a/repo-a: Forbidden
    ::debug::Provisioner app 947161494 installation 4101978852 couldn't reconcile dashboard for org-a/repo-a: boom
    ::warning::Provisioner couldn't reconcile dashboard for org-a/repo-a: boom
    ::error::Failed to reconcile dashboard for org-a/repo-a
    "
  `);
  expect(__getIssues("org-a", "repo-a")).toEqual([]);
});

it("fails over without repeating a close comment", async () => {
  const [[orgA, [repoA]]] = createTestInstallationAccounts([
    "Organization",
    100,
    "org-a",
    ["repo-a"],
  ]);
  const [[appA, [appAInstallationA]], [appB, [appBInstallationA]]] =
    createTestApps(
      ["App A", { issues: "write" }, [[orgA, "selected"]]],
      ["App B", { issues: "write" }, [[orgA, "selected"]]],
    );

  const appRegistry = createTestAppRegistry(
    createTestRepoRegistry(),
    {
      app: appA,
      provisioner: true,
      installations: [[appAInstallationA, [repoA]]],
    },
    {
      app: appB,
      provisioner: true,
      installations: [[appBInstallationA, [repoA]]],
    },
  );
  const { findProvisionerOctokit } = createTestOctokitFactory(appRegistry);
  const reconcileDashboards = createReconcileDashboards(findProvisionerOctokit);

  const config: ProviderConfig = {
    dashboards: { enabled: true },
    permissions: { rules: [] },
    provision: { rules: { secrets: [] } },
  };

  const discovered: DiscoveredRequester[] = [
    {
      requester: createRepoRef("org-a", "repo-a"),
      configPath: ".github/ghalactic/provision-github-tokens.yml",
      configSha: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      config: {
        $schema: "",
        dashboard: { enabled: true },
        tokens: {},
        provision: { secrets: {} },
      },
    },
  ];

  __setIssues(repoA.full_name, [
    createTestIssue(
      "org-a",
      "repo-a",
      7,
      "open",
      FAILURE_DASHBOARD_TITLE,
      null,
      [DASHBOARD_LABEL],
    ),
  ]);
  __setErrors("issues.update", [
    new TestRequestError(403, { message: "Resource not accessible" }),
  ]);

  await reconcileDashboards(
    testContext,
    config,
    discovered,
    [],
    new Map(),
    new Map(),
  );

  expect(__getOutput()).toMatchInlineSnapshot(`
    "::debug::Reconciling token dashboards
    ::debug::Found 1 open dashboard in org-a/repo-a
    ::debug::Provisioner app 571481606 installation 3349170939 couldn't reconcile dashboard for org-a/repo-a: Forbidden
    ::warning::Provisioner couldn't reconcile dashboard for org-a/repo-a: Forbidden
    ::debug::Found 1 open dashboard in org-a/repo-a
    Closed dashboard https://github.example.com/org-a/repo-a/issues/7
    "
  `);
  expect(__getIssues("org-a", "repo-a")[0]).toMatchObject({
    number: 7,
    state: "closed",
  });
  expect(__getIssueComments("org-a", "repo-a", 7)).toEqual([
    "Closing this dashboard because all issues have been resolved.",
  ]);
});

it("doesn't repeat an existing close comment", async () => {
  const [[orgA, [repoA]]] = createTestInstallationAccounts([
    "Organization",
    100,
    "org-a",
    ["repo-a"],
  ]);
  const [[appA, [appAInstallationA]]] = createTestApps([
    "App A",
    { issues: "write" },
    [[orgA, "selected"]],
  ]);

  const appRegistry = createTestAppRegistry(createTestRepoRegistry(), {
    app: appA,
    provisioner: true,
    installations: [[appAInstallationA, [repoA]]],
  });
  const { findProvisionerOctokit } = createTestOctokitFactory(appRegistry);
  const reconcileDashboards = createReconcileDashboards(findProvisionerOctokit);

  const config: ProviderConfig = {
    dashboards: { enabled: true },
    permissions: { rules: [] },
    provision: { rules: { secrets: [] } },
  };

  const discovered: DiscoveredRequester[] = [
    {
      requester: createRepoRef("org-a", "repo-a"),
      configPath: ".github/ghalactic/provision-github-tokens.yml",
      configSha: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      config: {
        $schema: "",
        dashboard: { enabled: true },
        tokens: {},
        provision: { secrets: {} },
      },
    },
  ];

  __setIssues(repoA.full_name, [
    createTestIssue(
      "org-a",
      "repo-a",
      7,
      "open",
      FAILURE_DASHBOARD_TITLE,
      null,
      [DASHBOARD_LABEL],
    ),
  ]);
  __setIssueComments("org-a", "repo-a", 7, [
    "A human comment.",
    "Closing this dashboard because all issues have been resolved.",
  ]);

  await reconcileDashboards(
    testContext,
    config,
    discovered,
    [],
    new Map(),
    new Map(),
  );

  expect(__getOutput()).toMatchInlineSnapshot(`
    "::debug::Reconciling token dashboards
    ::debug::Found 1 open dashboard in org-a/repo-a
    Closed dashboard https://github.example.com/org-a/repo-a/issues/7
    "
  `);
  expect(__getIssues("org-a", "repo-a")[0]).toMatchObject({
    number: 7,
    state: "closed",
  });
  expect(__getIssueComments("org-a", "repo-a", 7)).toEqual([
    "A human comment.",
    "Closing this dashboard because all issues have been resolved.",
  ]);
});

it("logs an error when no provisioner can reconcile the dashboard", async () => {
  const [[orgA, [repoA]]] = createTestInstallationAccounts([
    "Organization",
    100,
    "org-a",
    ["repo-a"],
  ]);
  const [[appA, [appAInstallationA]]] = createTestApps([
    "App A",
    { contents: "read" },
    [[orgA, "selected"]],
  ]);

  const appRegistry = createTestAppRegistry(createTestRepoRegistry(), {
    app: appA,
    provisioner: true,
    installations: [[appAInstallationA, [repoA]]],
  });
  const { findProvisionerOctokit } = createTestOctokitFactory(appRegistry);
  const reconcileDashboards = createReconcileDashboards(findProvisionerOctokit);

  const config: ProviderConfig = {
    dashboards: { enabled: true },
    permissions: { rules: [] },
    provision: { rules: { secrets: [] } },
  };

  const discovered: DiscoveredRequester[] = [
    {
      requester: createRepoRef("org-a", "repo-a"),
      configPath: ".github/ghalactic/provision-github-tokens.yml",
      configSha: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    },
  ];

  await reconcileDashboards(
    testContext,
    config,
    discovered,
    [],
    new Map(),
    new Map(),
  );

  expect(__getOutput()).toMatchInlineSnapshot(`
    "::debug::Reconciling token dashboards
    ::debug::Skipping provisioner app 947161494 installation 4101978852 because it's missing permissions {"issues":"write"}
    ::error::No provisioner can reconcile the dashboard for org-a/repo-a
    "
  `);
  expect(__getIssues("org-a", "repo-a")).toEqual([]);
});
