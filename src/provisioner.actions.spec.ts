import { join } from "node:path";
import { beforeEach, expect, it, vi } from "vitest";
import {
  __getOutput,
  __reset as __resetCore,
} from "../__mocks__/@actions/core.js";
import {
  __getOrgSecrets,
  __getRepoSecrets,
  __reset as __resetOctokit,
  __setEnvironments,
  __setErrors,
  __setOrgKeys,
  __setRepoKeys,
  TestRequestError,
} from "../__mocks__/@octokit/action.js";
import { createTestAppRegistry } from "../test/app-registry.js";
import { createTestSecretDec } from "../test/declaration.js";
import {
  createTestApps,
  createTestInstallationAccounts,
} from "../test/github-api.js";
import { createTestKeyPair } from "../test/key.js";
import { createTestOctokitFactory } from "../test/octokit-factory.js";
import {
  createTestAccountProvisionRequestTarget,
  createTestProvisionRequest,
  createTestRepoProvisionRequestTarget,
} from "../test/provision-request.js";
import { createTestRepoRegistry } from "../test/repo-registry.js";
import {
  createTestProvisionAuthTargetResult,
  createTestTokenAuthResult,
  createTestTokenCreationCreatedResult,
} from "../test/result.js";
import { createEncryptSecret } from "./encrypt-secret.js";
import { toMarkdown } from "./markdown.js";
import { createMarkdownProvisionExplainer } from "./provision-explainer/markdown.js";
import type {
  AccountSecretSelectedRepos,
  AccountSecretVisibility,
} from "./provision-request.js";
import { createProvisioner } from "./provisioner.js";

vi.mock("@actions/core");
vi.mock("@octokit/action");

const fixturesPath = join(import.meta.dirname, "testdata/provisioner/actions");

beforeEach(() => {
  __resetCore();
  __resetOctokit();
});

it("handles GitHub API errors when provisioning org-level Actions secrets", async () => {
  const [[accountA, [repoA], [[envA]]]] = createTestInstallationAccounts([
    "Organization",
    100,
    "account-a",
    [["repo-a", ["env-a"]]],
  ]);
  const [[appA, [appAInstallationA]]] = createTestApps([
    "App A",
    { organization_secrets: "write" },
    [[accountA, "selected"]],
  ]);
  const accountAActionsKey = await createTestKeyPair("actions.account-a");

  __setEnvironments([[repoA, [envA]]]);
  __setOrgKeys("account-a", { actions: accountAActionsKey });
  __setErrors("actions.createOrUpdateOrgSecret", [
    new TestRequestError(403, { message: "Resource not accessible" }),
  ]);

  const appRegistry = createTestAppRegistry(createTestRepoRegistry(), {
    app: appA,
    provisioner: true,
    installations: [[appAInstallationA, [repoA]]],
  });

  const { findProvisionerOctokit } = createTestOctokitFactory(appRegistry);
  const encryptSecret = vi.fn(createEncryptSecret());
  encryptSecret.mockResolvedValue(["XXXX", "XXXX"]);

  const provisionSecrets = createProvisioner(
    findProvisionerOctokit,
    encryptSecret,
  );

  const tokenAuthResult = createTestTokenAuthResult();
  const tokenResults = new Map([
    [
      tokenAuthResult,
      createTestTokenCreationCreatedResult({
        token: { token: "<token-a>", expires_at: "2001-02-03T04:05:06Z" },
      }),
    ],
  ]);

  const [[resultA, targetResultsA]] = await provisionSecrets(tokenResults, [
    {
      request: createTestProvisionRequest({
        secretDec: createTestSecretDec({
          github: { accounts: { "account-a": { actions: "private" } } },
        }),
      }),
      results: [
        createTestProvisionAuthTargetResult({
          target: createTestAccountProvisionRequestTarget(
            "actions",
            "account-a",
            "private",
          ),
          tokenAuthResult,
        }),
      ],
      isMissingTargets: false,
      isAllowed: true,
    },
  ]);

  const toMdast = createMarkdownProvisionExplainer();

  expect(__getOutput()).toMatchInlineSnapshot(`
    "::debug::Trying provisioner app 947161494 installation 2133206579

    Secret #1:

    ❌ Secret SECRET_A wasn't provisioned for repo account-a/repo-a:
      ❌ Failed to provision to GitHub Actions secret in account-a:
        ❌ Would've been readable by private repos
        ❌ Failed attempts:
          ❌ 403 - Forbidden
    ::debug::      {
    ::debug::        "message": "Resource not accessible"
    ::debug::      }

    "
  `);
  await expect(
    toMarkdown(toMdast(resultA, targetResultsA)),
  ).toMatchFileSnapshot(join(fixturesPath, "org-request-error/a.md"));
});

it("handles unexpected errors when provisioning org-level Actions secrets", async () => {
  const [[accountA, [repoA], [[envA]]]] = createTestInstallationAccounts([
    "Organization",
    100,
    "account-a",
    [["repo-a", ["env-a"]]],
  ]);
  const [[appA, [appAInstallationA]]] = createTestApps([
    "App A",
    { organization_secrets: "write" },
    [[accountA, "selected"]],
  ]);
  const accountAActionsKey = await createTestKeyPair("actions.account-a");

  __setEnvironments([[repoA, [envA]]]);
  __setOrgKeys("account-a", { actions: accountAActionsKey });

  const error = new Error("<message>");
  error.stack = "Error: <message>\n    at provisioner.ts:1:1";
  __setErrors("actions.createOrUpdateOrgSecret", [error]);

  const appRegistry = createTestAppRegistry(createTestRepoRegistry(), {
    app: appA,
    provisioner: true,
    installations: [[appAInstallationA, [repoA]]],
  });

  const { findProvisionerOctokit } = createTestOctokitFactory(appRegistry);
  const encryptSecret = vi.fn(createEncryptSecret());

  const provisionSecrets = createProvisioner(
    findProvisionerOctokit,
    encryptSecret,
  );

  const tokenAuthResult = createTestTokenAuthResult();
  const tokenResults = new Map([
    [
      tokenAuthResult,
      createTestTokenCreationCreatedResult({
        token: { token: "<token-a>", expires_at: "2001-02-03T04:05:06Z" },
      }),
    ],
  ]);

  const [[resultA, targetResultsA]] = await provisionSecrets(tokenResults, [
    {
      request: createTestProvisionRequest({
        secretDec: createTestSecretDec({
          github: { accounts: { "account-a": { actions: "private" } } },
        }),
      }),
      results: [
        createTestProvisionAuthTargetResult({
          target: createTestAccountProvisionRequestTarget(
            "actions",
            "account-a",
            "private",
          ),
          tokenAuthResult,
        }),
      ],
      isMissingTargets: false,
      isAllowed: true,
    },
  ]);

  const toMdast = createMarkdownProvisionExplainer();

  expect(__getOutput()).toMatchInlineSnapshot(`
    "::debug::Trying provisioner app 947161494 installation 2133206579

    Secret #1:

    ❌ Secret SECRET_A wasn't provisioned for repo account-a/repo-a:
      ❌ Failed to provision to GitHub Actions secret in account-a:
        ❌ Would've been readable by private repos
        ❌ Failed attempts:
          ❌ <message>
    ::debug::      Error: <message>
    ::debug::          at provisioner.ts:1:1

    "
  `);
  await expect(
    toMarkdown(toMdast(resultA, targetResultsA)),
  ).toMatchFileSnapshot(join(fixturesPath, "org-unexpected-error/a.md"));
});

it("can provision org-level Actions secrets", async () => {
  const [[accountA, [repoA], [[envA]]]] = createTestInstallationAccounts([
    "Organization",
    100,
    "account-a",
    [["repo-a", ["env-a"]]],
  ]);
  const [[appA, [appAInstallationA]]] = createTestApps([
    "App A",
    { organization_secrets: "write" },
    [[accountA, "selected"]],
  ]);
  const accountAActionsKey = await createTestKeyPair("actions.account-a");

  __setEnvironments([[repoA, [envA]]]);
  __setOrgKeys("account-a", { actions: accountAActionsKey });

  const appRegistry = createTestAppRegistry(createTestRepoRegistry(), {
    app: appA,
    provisioner: true,
    installations: [[appAInstallationA, [repoA]]],
  });

  const { findProvisionerOctokit } = createTestOctokitFactory(appRegistry);
  const encryptSecret = vi.fn(createEncryptSecret());

  const provisionSecrets = createProvisioner(
    findProvisionerOctokit,
    encryptSecret,
  );

  const tokenAuthResult = createTestTokenAuthResult();
  const tokenResults = new Map([
    [
      tokenAuthResult,
      createTestTokenCreationCreatedResult({
        token: { token: "<token-a>", expires_at: "2001-02-03T04:05:06Z" },
      }),
    ],
  ]);

  const [[resultA, targetResultsA]] = await provisionSecrets(tokenResults, [
    {
      request: createTestProvisionRequest({
        secretDec: createTestSecretDec({
          github: { accounts: { "account-a": { actions: "private" } } },
        }),
      }),
      results: [
        createTestProvisionAuthTargetResult({
          target: createTestAccountProvisionRequestTarget(
            "actions",
            "account-a",
            "private",
          ),
          tokenAuthResult,
        }),
      ],
      isMissingTargets: false,
      isAllowed: true,
    },
  ]);

  const toMdast = createMarkdownProvisionExplainer();

  expect(__getOrgSecrets("account-a")).toEqual({
    actions: { SECRET_A: { value: "<token-a>", visibility: "private" } },
    agents: {},
    codespaces: {},
    dependabot: {},
  });
  expect(__getOutput()).toMatchInlineSnapshot(`
    "::debug::Trying provisioner app 947161494 installation 2133206579

    Secret #1:

    ✅ Secret SECRET_A was provisioned for repo account-a/repo-a:
      ✅ Provisioned to GitHub Actions secret in account-a
        ✅ Readable by private repos

    "
  `);
  await expect(
    toMarkdown(toMdast(resultA, targetResultsA)),
  ).toMatchFileSnapshot(join(fixturesPath, "org/a.md"));
});

it("handles GitHub API errors when provisioning repo-level Actions secrets", async () => {
  const [[accountA, [repoA], [[envA]]]] = createTestInstallationAccounts([
    "Organization",
    100,
    "account-a",
    [["repo-a", ["env-a"]]],
  ]);
  const [[appA, [appAInstallationA]]] = createTestApps([
    "App A",
    { secrets: "write" },
    [[accountA, "selected"]],
  ]);
  const accountARepoAActionsKey = await createTestKeyPair(
    "actions.account-a/repo-a",
  );

  __setEnvironments([[repoA, [envA]]]);
  __setRepoKeys("account-a", "repo-a", { actions: accountARepoAActionsKey });

  const appRegistry = createTestAppRegistry(createTestRepoRegistry(), {
    app: appA,
    provisioner: true,
    installations: [[appAInstallationA, [repoA]]],
  });

  const { findProvisionerOctokit } = createTestOctokitFactory(appRegistry);
  const encryptSecret = vi.fn(createEncryptSecret());
  encryptSecret.mockResolvedValue(["XXXX", "XXXX"]);

  const provisionSecrets = createProvisioner(
    findProvisionerOctokit,
    encryptSecret,
  );

  const tokenAuthResult = createTestTokenAuthResult();
  const tokenResults = new Map([
    [
      tokenAuthResult,
      createTestTokenCreationCreatedResult({
        token: { token: "<token-a>", expires_at: "2001-02-03T04:05:06Z" },
      }),
    ],
  ]);

  const [[resultA, targetResultsA]] = await provisionSecrets(tokenResults, [
    {
      request: createTestProvisionRequest({
        secretDec: createTestSecretDec({
          github: { repos: { "account-a/repo-a": { actions: true } } },
        }),
        to: [
          createTestRepoProvisionRequestTarget(
            "actions",
            "account-a",
            "repo-a",
            "private",
          ),
        ],
      }),
      results: [
        createTestProvisionAuthTargetResult({
          target: createTestRepoProvisionRequestTarget(
            "actions",
            "account-a",
            "repo-a",
            "private",
          ),
          tokenAuthResult,
        }),
      ],
      isMissingTargets: false,
      isAllowed: true,
    },
  ]);

  const toMdast = createMarkdownProvisionExplainer();

  expect(__getOutput()).toMatchInlineSnapshot(`
    "::debug::Trying provisioner app 947161494 installation 2133206579

    Secret #1:

    ❌ Secret SECRET_A wasn't provisioned for repo account-a/repo-a:
      ❌ Failed to provision to GitHub Actions secret in account-a/repo-a:
        ❌ Failed attempts:
          ❌ 401 - Unauthorized
    ::debug::      (no response data)

    "
  `);
  await expect(
    toMarkdown(toMdast(resultA, targetResultsA)),
  ).toMatchFileSnapshot(join(fixturesPath, "repo-request-error/a.md"));
});

it("handles unexpected errors when provisioning repo-level Actions secrets", async () => {
  const [[accountA, [repoA], [[envA]]]] = createTestInstallationAccounts([
    "Organization",
    100,
    "account-a",
    [["repo-a", ["env-a"]]],
  ]);
  const [[appA, [appAInstallationA]]] = createTestApps([
    "App A",
    { secrets: "write" },
    [[accountA, "selected"]],
  ]);
  const accountARepoAActionsKey = await createTestKeyPair(
    "actions.account-a/repo-a",
  );

  __setEnvironments([[repoA, [envA]]]);
  __setRepoKeys("account-a", "repo-a", { actions: accountARepoAActionsKey });

  const error = new Error("<message>");
  error.stack = "Error: <message>\n    at provisioner.ts:1:1";
  __setErrors("actions.createOrUpdateRepoSecret", [error]);

  const appRegistry = createTestAppRegistry(createTestRepoRegistry(), {
    app: appA,
    provisioner: true,
    installations: [[appAInstallationA, [repoA]]],
  });

  const { findProvisionerOctokit } = createTestOctokitFactory(appRegistry);
  const encryptSecret = vi.fn(createEncryptSecret());

  const provisionSecrets = createProvisioner(
    findProvisionerOctokit,
    encryptSecret,
  );

  const tokenAuthResult = createTestTokenAuthResult();
  const tokenResults = new Map([
    [
      tokenAuthResult,
      createTestTokenCreationCreatedResult({
        token: { token: "<token-a>", expires_at: "2001-02-03T04:05:06Z" },
      }),
    ],
  ]);

  const [[resultA, targetResultsA]] = await provisionSecrets(tokenResults, [
    {
      request: createTestProvisionRequest({
        secretDec: createTestSecretDec({
          github: { repos: { "account-a/repo-a": { actions: true } } },
        }),
        to: [
          createTestRepoProvisionRequestTarget(
            "actions",
            "account-a",
            "repo-a",
            "private",
          ),
        ],
      }),
      results: [
        createTestProvisionAuthTargetResult({
          target: createTestRepoProvisionRequestTarget(
            "actions",
            "account-a",
            "repo-a",
            "private",
          ),
          tokenAuthResult,
        }),
      ],
      isMissingTargets: false,
      isAllowed: true,
    },
  ]);

  const toMdast = createMarkdownProvisionExplainer();

  expect(__getOutput()).toMatchInlineSnapshot(`
    "::debug::Trying provisioner app 947161494 installation 2133206579

    Secret #1:

    ❌ Secret SECRET_A wasn't provisioned for repo account-a/repo-a:
      ❌ Failed to provision to GitHub Actions secret in account-a/repo-a:
        ❌ Failed attempts:
          ❌ <message>
    ::debug::      Error: <message>
    ::debug::          at provisioner.ts:1:1

    "
  `);
  await expect(
    toMarkdown(toMdast(resultA, targetResultsA)),
  ).toMatchFileSnapshot(join(fixturesPath, "repo-unexpected-error/a.md"));
});

it("can provision repo-level Actions secrets", async () => {
  const [[accountA, [repoA], [[envA]]]] = createTestInstallationAccounts([
    "Organization",
    100,
    "account-a",
    [["repo-a", ["env-a"]]],
  ]);
  const [[appA, [appAInstallationA]], [appB, [appBInstallationA]]] =
    createTestApps(
      ["App A", { secrets: "write" }, [[accountA, "selected"]]],
      ["App B", { organization_secrets: "write" }, [[accountA, "selected"]]],
    );
  const accountARepoAActionsKey = await createTestKeyPair(
    "actions.account-a/repo-a",
  );

  __setEnvironments([[repoA, [envA]]]);
  __setRepoKeys("account-a", "repo-a", { actions: accountARepoAActionsKey });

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
  const encryptSecret = vi.fn(createEncryptSecret());

  const provisionSecrets = createProvisioner(
    findProvisionerOctokit,
    encryptSecret,
  );

  const tokenAuthResult = createTestTokenAuthResult();
  const tokenResults = new Map([
    [
      tokenAuthResult,
      createTestTokenCreationCreatedResult({
        token: { token: "<token-a>", expires_at: "2001-02-03T04:05:06Z" },
      }),
    ],
  ]);

  const [[resultA, targetResultsA]] = await provisionSecrets(tokenResults, [
    {
      request: createTestProvisionRequest({
        secretDec: createTestSecretDec({
          github: { repos: { "account-a/repo-a": { actions: true } } },
        }),
        to: [
          createTestRepoProvisionRequestTarget(
            "actions",
            "account-a",
            "repo-a",
            "private",
          ),
        ],
      }),
      results: [
        createTestProvisionAuthTargetResult({
          target: createTestRepoProvisionRequestTarget(
            "actions",
            "account-a",
            "repo-a",
            "private",
          ),
          tokenAuthResult,
        }),
      ],
      isMissingTargets: false,
      isAllowed: true,
    },
  ]);

  const toMdast = createMarkdownProvisionExplainer();

  expect(__getRepoSecrets("account-a", "repo-a")).toEqual({
    actions: { SECRET_A: "<token-a>" },
    agents: {},
    codespaces: {},
    dependabot: {},
  });
  expect(__getOutput()).toMatchInlineSnapshot(`
    "::debug::Skipping provisioner app 571481606 installation 1539634462 because it's missing permissions {"secrets":"write"}
    ::debug::Trying provisioner app 947161494 installation 2133206579

    Secret #1:

    ✅ Secret SECRET_A was provisioned for repo account-a/repo-a:
      ✅ Provisioned to GitHub Actions secret in account-a/repo-a

    "
  `);
  await expect(
    toMarkdown(toMdast(resultA, targetResultsA)),
  ).toMatchFileSnapshot(join(fixturesPath, "repo/a.md"));
});

const selectedRepos: AccountSecretSelectedRepos = {
  patterns: ["repo-*"],
  repos: [
    {
      ref: { account: "account-a", repo: "repo-a" },
      id: 111,
      visibility: "private",
      customProperties: {},
    },
    {
      ref: { account: "account-a", repo: "repo-b" },
      id: 222,
      visibility: "private",
      customProperties: {},
    },
  ],
};

const emptySelection: AccountSecretSelectedRepos = { patterns: [], repos: [] };

it.each<
  [
    type: "actions" | "agents" | "codespaces" | "dependabot",
    visibility: AccountSecretVisibility,
    expectedVisibility: "all" | "private" | "selected",
    expectedSelectedRepositoryIds: number[] | undefined,
  ]
>([
  ["actions", "all", "all", undefined],
  ["actions", "private", "private", undefined],
  ["actions", selectedRepos, "selected", [111, 222]],
  ["actions", emptySelection, "selected", []],
  ["agents", "all", "all", undefined],
  ["agents", "private", "private", undefined],
  ["agents", selectedRepos, "selected", [111, 222]],
  ["agents", emptySelection, "selected", []],
  ["codespaces", "all", "all", undefined],
  ["codespaces", "private", "private", undefined],
  ["codespaces", selectedRepos, "selected", [111, 222]],
  ["codespaces", emptySelection, "selected", []],
  ["dependabot", "all", "all", undefined],
  ["dependabot", "private", "private", undefined],
  ["dependabot", selectedRepos, "selected", [111, 222]],
  ["dependabot", emptySelection, "selected", []],
])(
  "provisions a %s org secret with the account visibility",
  async (
    type,
    visibility,
    expectedVisibility,
    expectedSelectedRepositoryIds,
  ) => {
    const [[accountA, [repoA]]] = createTestInstallationAccounts([
      "Organization",
      100,
      "account-a",
      ["repo-a"],
    ]);
    const [[appA, [appAInstallationA]]] = createTestApps([
      "App A",
      {
        organization_secrets: "write",
        organization_agent_secrets: "write",
        organization_codespaces_secrets: "write",
        organization_dependabot_secrets: "write",
      },
      [[accountA, "selected"]],
    ]);
    const accountAKey = await createTestKeyPair(`${type}.account-a`);

    __setOrgKeys("account-a", { [type]: accountAKey });

    const appRegistry = createTestAppRegistry(createTestRepoRegistry(), {
      app: appA,
      provisioner: true,
      installations: [[appAInstallationA, [repoA]]],
    });

    const { findProvisionerOctokit } = createTestOctokitFactory(appRegistry);
    const encryptSecret = vi.fn(createEncryptSecret());
    const provisionSecrets = createProvisioner(
      findProvisionerOctokit,
      encryptSecret,
    );

    const tokenAuthResult = createTestTokenAuthResult();
    const tokenResults = new Map([
      [
        tokenAuthResult,
        createTestTokenCreationCreatedResult({
          token: { token: "<token-a>", expires_at: "2001-02-03T04:05:06Z" },
        }),
      ],
    ]);

    await provisionSecrets(tokenResults, [
      {
        request: createTestProvisionRequest(),
        results: [
          createTestProvisionAuthTargetResult({
            target: createTestAccountProvisionRequestTarget(
              type,
              "account-a",
              visibility,
            ),
            tokenAuthResult,
          }),
        ],
        isMissingTargets: false,
        isAllowed: true,
      },
    ]);

    expect(__getOrgSecrets("account-a")[type]).toEqual({
      SECRET_A: {
        value: "<token-a>",
        visibility: expectedVisibility,
        ...(expectedSelectedRepositoryIds == null
          ? {}
          : { selectedRepositoryIds: expectedSelectedRepositoryIds }),
      },
    });
  },
);
