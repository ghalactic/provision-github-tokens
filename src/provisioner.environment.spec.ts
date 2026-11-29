import { join } from "node:path";
import { beforeEach, expect, it, vi } from "vitest";
import {
  __getOutput,
  __reset as __resetCore,
} from "../__mocks__/@actions/core.js";
import {
  __getEnvSecrets,
  __reset as __resetOctokit,
  __setEnvironments,
  __setErrors,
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
  createTestEnvironmentProvisionRequestTarget,
  createTestProvisionRequest,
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
  "testdata/provisioner/environments",
);

beforeEach(() => {
  __resetCore();
  __resetOctokit();
});

it("handles GitHub API errors when provisioning environment secrets", async () => {
  const [[accountA, [repoA], [[envA]]]] = createTestInstallationAccounts([
    "Organization",
    100,
    "account-a",
    [["repo-a", ["env-a"]]],
  ]);
  const [[appA, [appAInstallationA]]] = createTestApps([
    "App A",
    { environments: "write" },
    [[accountA, "selected"]],
  ]);
  const accountARepoAEnvAKey = await createTestKeyPair(
    "environment.account-a/repo-a/env-a",
  );

  __setEnvironments([[repoA, [envA]]]);
  __setRepoKeys("account-a", "repo-a", {
    environments: { "env-a": accountARepoAEnvAKey },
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
          github: {
            repos: { "account-a/repo-a": { environments: ["env-a"] } },
          },
        }),
        to: [
          createTestEnvironmentProvisionRequestTarget(
            "account-a",
            "repo-a",
            "env-a",
            "private",
          ),
        ],
      }),
      results: [
        createTestProvisionAuthTargetResult({
          target: createTestEnvironmentProvisionRequestTarget(
            "account-a",
            "repo-a",
            "env-a",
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
      ❌ Failed to provision to GitHub environment env-a secret in account-a/repo-a:
        ❌ Failed attempts:
          ❌ 401 - Unauthorized
    ::debug::      (no response data)

    "
  `);
  await expect(
    toMarkdown(toMdast(resultA, targetResultsA)),
  ).toMatchFileSnapshot(join(fixturesPath, "request-error/a.md"));
});

it("handles unexpected errors when provisioning environment secrets", async () => {
  const [[accountA, [repoA], [[envA]]]] = createTestInstallationAccounts([
    "Organization",
    100,
    "account-a",
    [["repo-a", ["env-a"]]],
  ]);
  const [[appA, [appAInstallationA]]] = createTestApps([
    "App A",
    { environments: "write" },
    [[accountA, "selected"]],
  ]);
  const accountARepoAEnvAKey = await createTestKeyPair(
    "environment.account-a/repo-a/env-a",
  );

  __setEnvironments([[repoA, [envA]]]);
  __setRepoKeys("account-a", "repo-a", {
    environments: { "env-a": accountARepoAEnvAKey },
  });

  const error = new Error("<message>");
  error.stack = "Error: <message>\n    at provisioner.ts:1:1";
  __setErrors("actions.createOrUpdateEnvironmentSecret", [error]);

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
          github: {
            repos: { "account-a/repo-a": { environments: ["env-a"] } },
          },
        }),
        to: [
          createTestEnvironmentProvisionRequestTarget(
            "account-a",
            "repo-a",
            "env-a",
            "private",
          ),
        ],
      }),
      results: [
        createTestProvisionAuthTargetResult({
          target: createTestEnvironmentProvisionRequestTarget(
            "account-a",
            "repo-a",
            "env-a",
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
      ❌ Failed to provision to GitHub environment env-a secret in account-a/repo-a:
        ❌ Failed attempts:
          ❌ <message>
    ::debug::      Error: <message>
    ::debug::          at provisioner.ts:1:1

    "
  `);
  await expect(
    toMarkdown(toMdast(resultA, targetResultsA)),
  ).toMatchFileSnapshot(join(fixturesPath, "unexpected-error/a.md"));
});

it("can provision environment secrets", async () => {
  const [[accountA, [repoA], [[envA]]]] = createTestInstallationAccounts([
    "Organization",
    100,
    "account-a",
    [["repo-a", ["env-a"]]],
  ]);
  const [[appA, [appAInstallationA]]] = createTestApps([
    "App A",
    { environments: "write" },
    [[accountA, "selected"]],
  ]);
  const accountARepoAEnvAKey = await createTestKeyPair(
    "environment.account-a/repo-a/env-a",
  );

  __setEnvironments([[repoA, [envA]]]);
  __setRepoKeys("account-a", "repo-a", {
    environments: { "env-a": accountARepoAEnvAKey },
  });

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
          github: {
            repos: { "account-a/repo-a": { environments: ["env-a"] } },
          },
        }),
        to: [
          createTestEnvironmentProvisionRequestTarget(
            "account-a",
            "repo-a",
            "env-a",
            "private",
          ),
        ],
      }),
      results: [
        createTestProvisionAuthTargetResult({
          target: createTestEnvironmentProvisionRequestTarget(
            "account-a",
            "repo-a",
            "env-a",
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

  expect(__getEnvSecrets("account-a", "repo-a", "env-a")).toEqual({
    SECRET_A: "<token-a>",
  });
  expect(__getOutput()).toMatchInlineSnapshot(`
    "::debug::Trying provisioner app 947161494 installation 2133206579

    Secret #1:

    ✅ Secret SECRET_A was provisioned for repo account-a/repo-a:
      ✅ Provisioned to GitHub environment env-a secret in account-a/repo-a

    "
  `);
  await expect(
    toMarkdown(toMdast(resultA, targetResultsA)),
  ).toMatchFileSnapshot(join(fixturesPath, "environment/a.md"));
});
