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
import { createProvisioner } from "./provisioner.js";

vi.mock("@actions/core");
vi.mock("@octokit/action");

const fixturesPath = join(
  import.meta.dirname,
  "testdata/provisioner/codespaces",
);

beforeEach(() => {
  __resetCore();
  __resetOctokit();
});

it("handles GitHub API errors when provisioning org-level Codespaces secrets", async () => {
  const [[accountA, [repoA], [[envA]]]] = createTestInstallationAccounts([
    "Organization",
    100,
    "account-a",
    [["repo-a", ["env-a"]]],
  ]);
  const [[appA, [appAInstallationA]]] = createTestApps([
    "App A",
    { organization_codespaces_secrets: "write" },
    [[accountA, "selected"]],
  ]);
  const accountACodespacesKey = await createTestKeyPair("codespaces.account-a");

  __setEnvironments([[repoA, [envA]]]);
  __setOrgKeys("account-a", { codespaces: accountACodespacesKey });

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
          github: { accounts: { "account-a": { codespaces: "private" } } },
        }),
        to: [
          createTestAccountProvisionRequestTarget(
            "codespaces",
            "account-a",
            "private",
          ),
        ],
      }),
      results: [
        createTestProvisionAuthTargetResult({
          target: createTestAccountProvisionRequestTarget(
            "codespaces",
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
      ❌ Failed to provision to GitHub Codespaces secret in account-a:
        ❌ Would've been readable by private repos
        ❌ Failed attempts:
          ❌ 401 - Unauthorized
    ::debug::      (no response data)

    "
  `);
  await expect(
    toMarkdown(toMdast(resultA, targetResultsA)),
  ).toMatchFileSnapshot(join(fixturesPath, "org-request-error/a.md"));
});

it("handles unexpected errors when provisioning org-level Codespaces secrets", async () => {
  const [[accountA, [repoA], [[envA]]]] = createTestInstallationAccounts([
    "Organization",
    100,
    "account-a",
    [["repo-a", ["env-a"]]],
  ]);
  const [[appA, [appAInstallationA]]] = createTestApps([
    "App A",
    { organization_codespaces_secrets: "write" },
    [[accountA, "selected"]],
  ]);
  const accountACodespacesKey = await createTestKeyPair("codespaces.account-a");

  __setEnvironments([[repoA, [envA]]]);
  __setOrgKeys("account-a", { codespaces: accountACodespacesKey });

  const error = new Error("<message>");
  error.stack = "Error: <message>\n    at provisioner.ts:1:1";
  __setErrors("codespaces.createOrUpdateOrgSecret", [error]);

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
          github: { accounts: { "account-a": { codespaces: "private" } } },
        }),
        to: [
          createTestAccountProvisionRequestTarget(
            "codespaces",
            "account-a",
            "private",
          ),
        ],
      }),
      results: [
        createTestProvisionAuthTargetResult({
          target: createTestAccountProvisionRequestTarget(
            "codespaces",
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
      ❌ Failed to provision to GitHub Codespaces secret in account-a:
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

it("can provision org-level Codespaces secrets", async () => {
  const [[accountA, [repoA], [[envA]]]] = createTestInstallationAccounts([
    "Organization",
    100,
    "account-a",
    [["repo-a", ["env-a"]]],
  ]);
  const [[appA, [appAInstallationA]]] = createTestApps([
    "App A",
    { organization_codespaces_secrets: "write" },
    [[accountA, "selected"]],
  ]);
  const accountACodespacesKey = await createTestKeyPair("codespaces.account-a");

  __setEnvironments([[repoA, [envA]]]);
  __setOrgKeys("account-a", { codespaces: accountACodespacesKey });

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
          github: { accounts: { "account-a": { codespaces: "private" } } },
        }),
        to: [
          createTestAccountProvisionRequestTarget(
            "codespaces",
            "account-a",
            "private",
          ),
        ],
      }),
      results: [
        createTestProvisionAuthTargetResult({
          target: createTestAccountProvisionRequestTarget(
            "codespaces",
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
    actions: {},
    agents: {},
    codespaces: { SECRET_A: { value: "<token-a>", visibility: "private" } },
    dependabot: {},
  });
  expect(__getOutput()).toMatchInlineSnapshot(`
    "::debug::Trying provisioner app 947161494 installation 2133206579

    Secret #1:

    ✅ Secret SECRET_A was provisioned for repo account-a/repo-a:
      ✅ Provisioned to GitHub Codespaces secret in account-a
        ✅ Readable by private repos

    "
  `);
  await expect(
    toMarkdown(toMdast(resultA, targetResultsA)),
  ).toMatchFileSnapshot(join(fixturesPath, "org/a.md"));
});

it("handles GitHub API errors when provisioning repo-level Codespaces secrets", async () => {
  const [[accountA, [repoA], [[envA]]]] = createTestInstallationAccounts([
    "Organization",
    100,
    "account-a",
    [["repo-a", ["env-a"]]],
  ]);
  const [[appA, [appAInstallationA]]] = createTestApps([
    "App A",
    { codespaces_secrets: "write" },
    [[accountA, "selected"]],
  ]);
  const accountARepoACodespacesKey = await createTestKeyPair(
    "codespaces.account-a/repo-a",
  );

  __setEnvironments([[repoA, [envA]]]);
  __setRepoKeys("account-a", "repo-a", {
    codespaces: accountARepoACodespacesKey,
  });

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
          github: { repos: { "account-a/repo-a": { codespaces: true } } },
        }),
        to: [
          createTestRepoProvisionRequestTarget(
            "codespaces",
            "account-a",
            "repo-a",
            "private",
          ),
        ],
      }),
      results: [
        createTestProvisionAuthTargetResult({
          target: createTestRepoProvisionRequestTarget(
            "codespaces",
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
      ❌ Failed to provision to GitHub Codespaces secret in account-a/repo-a:
        ❌ Failed attempts:
          ❌ 401 - Unauthorized
    ::debug::      (no response data)

    "
  `);
  await expect(
    toMarkdown(toMdast(resultA, targetResultsA)),
  ).toMatchFileSnapshot(join(fixturesPath, "repo-request-error/a.md"));
});

it("handles unexpected errors when provisioning repo-level Codespaces secrets", async () => {
  const [[accountA, [repoA], [[envA]]]] = createTestInstallationAccounts([
    "Organization",
    100,
    "account-a",
    [["repo-a", ["env-a"]]],
  ]);
  const [[appA, [appAInstallationA]]] = createTestApps([
    "App A",
    { codespaces_secrets: "write" },
    [[accountA, "selected"]],
  ]);
  const accountARepoACodespacesKey = await createTestKeyPair(
    "codespaces.account-a/repo-a",
  );

  __setEnvironments([[repoA, [envA]]]);
  __setRepoKeys("account-a", "repo-a", {
    codespaces: accountARepoACodespacesKey,
  });

  const error = new Error("<message>");
  error.stack = "Error: <message>\n    at provisioner.ts:1:1";
  __setErrors("codespaces.createOrUpdateRepoSecret", [error]);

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
          github: { repos: { "account-a/repo-a": { codespaces: true } } },
        }),
        to: [
          createTestRepoProvisionRequestTarget(
            "codespaces",
            "account-a",
            "repo-a",
            "private",
          ),
        ],
      }),
      results: [
        createTestProvisionAuthTargetResult({
          target: createTestRepoProvisionRequestTarget(
            "codespaces",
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
      ❌ Failed to provision to GitHub Codespaces secret in account-a/repo-a:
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

it("can provision repo-level Codespaces secrets", async () => {
  const [[accountA, [repoA], [[envA]]]] = createTestInstallationAccounts([
    "Organization",
    100,
    "account-a",
    [["repo-a", ["env-a"]]],
  ]);
  const [[appA, [appAInstallationA]], [appB, [appBInstallationA]]] =
    createTestApps(
      ["App A", { codespaces_secrets: "write" }, [[accountA, "selected"]]],
      [
        "App B",
        { organization_codespaces_secrets: "write" },
        [[accountA, "selected"]],
      ],
    );
  const accountARepoACodespacesKey = await createTestKeyPair(
    "codespaces.account-a/repo-a",
  );

  __setEnvironments([[repoA, [envA]]]);
  __setRepoKeys("account-a", "repo-a", {
    codespaces: accountARepoACodespacesKey,
  });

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
          github: { repos: { "account-a/repo-a": { codespaces: true } } },
        }),
        to: [
          createTestRepoProvisionRequestTarget(
            "codespaces",
            "account-a",
            "repo-a",
            "private",
          ),
        ],
      }),
      results: [
        createTestProvisionAuthTargetResult({
          target: createTestRepoProvisionRequestTarget(
            "codespaces",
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
    actions: {},
    agents: {},
    codespaces: { SECRET_A: "<token-a>" },
    dependabot: {},
  });
  expect(__getOutput()).toMatchInlineSnapshot(`
    "::debug::Skipping provisioner app 571481606 installation 1539634462 because it's missing permissions {"codespaces_secrets":"write"}
    ::debug::Trying provisioner app 947161494 installation 2133206579

    Secret #1:

    ✅ Secret SECRET_A was provisioned for repo account-a/repo-a:
      ✅ Provisioned to GitHub Codespaces secret in account-a/repo-a

    "
  `);
  await expect(
    toMarkdown(toMdast(resultA, targetResultsA)),
  ).toMatchFileSnapshot(join(fixturesPath, "repo/a.md"));
});
