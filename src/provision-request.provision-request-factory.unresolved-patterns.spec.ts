import { expect, it, vi } from "vitest";
import { createTestAppRegistry } from "../test/app-registry.js";
import {
  createTestSecretDec,
  createTestTokenDec,
} from "../test/declaration.js";
import { createTestEnvironmentResolver } from "../test/environment-resolver.js";
import {
  createTestApps,
  createTestInstallationAccounts,
} from "../test/github-api.js";
import { createTestRepoRegistry } from "../test/repo-registry.js";
import { type RepoReference } from "./github-reference.js";
import { createProvisionRequestFactory } from "./provision-request.js";
import { createTokenDeclarationRegistry } from "./token-declaration-registry.js";
import { normalizeTokenReference } from "./token-reference.js";

vi.mock("@actions/core");
vi.mock("@octokit/action");

it("reports unresolved literal and wildcard account and repo patterns", async () => {
  const repoA: RepoReference = { account: "account-a", repo: "repo-a" };

  const declarationRegistry = createTokenDeclarationRegistry();
  const [[accountA, reposA], [accountB]] = createTestInstallationAccounts(
    ["Organization", 100, "account-a", ["repo-a"]],
    ["Organization", 200, "account-b"],
  );
  const [[appA, [appAInstallationA, appAInstallationB]]] = createTestApps([
    "App A",
    {},
    [
      [accountA, "selected"],
      [accountB, "selected"],
    ],
  ]);
  const repoRegistry = createTestRepoRegistry();
  const appRegistry = createTestAppRegistry(repoRegistry, {
    app: appA,
    provisioner: true,
    installations: [
      [appAInstallationA, reposA],
      [appAInstallationB, []],
    ],
  });
  const createProvisionRequest = createProvisionRequestFactory(
    declarationRegistry,
    appRegistry,
    repoRegistry,
    createTestEnvironmentResolver(),
  );

  const tokenDecA = createTestTokenDec({ shared: true });
  declarationRegistry.registerDeclaration(repoA, "token-a", tokenDecA);

  const request = await createProvisionRequest(
    repoA,
    "SECRET_A",
    createTestSecretDec({
      token: normalizeTokenReference(repoA, "token-a"),
      github: {
        accounts: {
          "account-a": { actions: "all" },
          "missing-account": { actions: "all" },
          "missing-*": { actions: "all" },
        },
        repos: {
          "account-a/repo-a": { actions: true },
          "account-a/missing": { actions: true },
          "account-a/missing-*": { actions: true },
        },
      },
    }),
  );

  expect(
    request.unresolvedPatterns.map((record) => [
      record.scope,
      record.pattern.toString(),
      record.pattern.isLiteral,
      record.isConfigIssue,
    ]),
  ).toStrictEqual([
    ["account", "missing-account", true, true],
    ["account", "missing-*", false, false],
    ["repo", "account-a/missing", true, true],
    ["repo", "account-a/missing-*", false, false],
  ]);
});

it("skips entries that declare nothing", async () => {
  const repoA: RepoReference = { account: "account-a", repo: "repo-a" };

  const declarationRegistry = createTokenDeclarationRegistry();
  const [[accountA, reposA]] = createTestInstallationAccounts([
    "Organization",
    100,
    "account-a",
    ["repo-a"],
  ]);
  const [[appA, [appAInstallationA]]] = createTestApps([
    "App A",
    {},
    [[accountA, "selected"]],
  ]);
  const repoRegistry = createTestRepoRegistry();
  const appRegistry = createTestAppRegistry(repoRegistry, {
    app: appA,
    provisioner: true,
    installations: [[appAInstallationA, reposA]],
  });
  const createProvisionRequest = createProvisionRequestFactory(
    declarationRegistry,
    appRegistry,
    repoRegistry,
    createTestEnvironmentResolver(),
  );

  const tokenDecA = createTestTokenDec({ shared: true });
  declarationRegistry.registerDeclaration(repoA, "token-a", tokenDecA);

  const request = await createProvisionRequest(
    repoA,
    "SECRET_A",
    createTestSecretDec({
      token: normalizeTokenReference(repoA, "token-a"),
      github: {
        accounts: {
          "missing-account": { actions: false },
          "also-missing": {},
        },
        repos: {
          "account-a/missing": { actions: false },
          "account-a/also-missing": {},
        },
      },
    }),
  );

  expect(request.unresolvedPatterns).toStrictEqual([]);
});

it("deduplicates selected-repo patterns across secret types", async () => {
  const repoA: RepoReference = { account: "account-a", repo: "repo-a" };

  const declarationRegistry = createTokenDeclarationRegistry();
  const [[accountA, reposA]] = createTestInstallationAccounts([
    "Organization",
    100,
    "account-a",
    ["repo-a", "repo-b"],
  ]);
  const [[appA, [appAInstallationA]]] = createTestApps([
    "App A",
    {},
    [[accountA, "selected"]],
  ]);
  const repoRegistry = createTestRepoRegistry();
  const appRegistry = createTestAppRegistry(repoRegistry, {
    app: appA,
    provisioner: true,
    installations: [[appAInstallationA, reposA]],
  });
  const createProvisionRequest = createProvisionRequestFactory(
    declarationRegistry,
    appRegistry,
    repoRegistry,
    createTestEnvironmentResolver(),
  );

  const tokenDecA = createTestTokenDec({ shared: true });
  declarationRegistry.registerDeclaration(repoA, "token-a", tokenDecA);

  const request = await createProvisionRequest(
    repoA,
    "SECRET_A",
    createTestSecretDec({
      token: normalizeTokenReference(repoA, "token-a"),
      github: {
        account: {
          actions: ["repo-*", "missing", "missing-*", "missing"],
          codespaces: ["missing"],
        },
      },
    }),
  );

  expect(
    request.unresolvedPatterns.map((record) =>
      record.scope === "selectedRepo"
        ? [
            record.scope,
            record.account,
            record.pattern.toString(),
            record.secretTypes,
            record.isConfigIssue,
          ]
        : [record.scope],
    ),
  ).toStrictEqual([
    ["selectedRepo", "account-a", "missing", ["actions", "codespaces"], true],
    ["selectedRepo", "account-a", "missing-*", ["actions"], false],
  ]);
});

it("reports selected-repo misses for pattern accounts even when a later pattern wins", async () => {
  const repoA: RepoReference = { account: "account-a", repo: "repo-a" };

  const declarationRegistry = createTokenDeclarationRegistry();
  const [[accountA, reposA]] = createTestInstallationAccounts([
    "Organization",
    100,
    "account-a",
    ["repo-a", "repo-b"],
  ]);
  const [[appA, [appAInstallationA]]] = createTestApps([
    "App A",
    {},
    [[accountA, "selected"]],
  ]);
  const repoRegistry = createTestRepoRegistry();
  const appRegistry = createTestAppRegistry(repoRegistry, {
    app: appA,
    provisioner: true,
    installations: [[appAInstallationA, reposA]],
  });
  const createProvisionRequest = createProvisionRequestFactory(
    declarationRegistry,
    appRegistry,
    repoRegistry,
    createTestEnvironmentResolver(),
  );

  const tokenDecA = createTestTokenDec({ shared: true });
  declarationRegistry.registerDeclaration(repoA, "token-a", tokenDecA);

  const request = await createProvisionRequest(
    repoA,
    "SECRET_A",
    createTestSecretDec({
      token: normalizeTokenReference(repoA, "token-a"),
      github: {
        accounts: {
          "account-a": { actions: ["missing"] },
          "account-*": { actions: ["repo-*"] },
        },
      },
    }),
  );

  expect(
    request.unresolvedPatterns.map((record) =>
      record.scope === "selectedRepo"
        ? [
            record.scope,
            record.account,
            record.pattern.toString(),
            record.secretTypes,
            record.isConfigIssue,
          ]
        : [record.scope],
    ),
  ).toStrictEqual([
    ["selectedRepo", "account-a", "missing", ["actions"], true],
  ]);
});

it("only reports an environment as a config issue when it matches in no addressed repo", async () => {
  const repoA: RepoReference = { account: "account-a", repo: "repo-a" };
  const repoB: RepoReference = { account: "account-a", repo: "repo-b" };

  const declarationRegistry = createTokenDeclarationRegistry();
  const environmentResolver = createTestEnvironmentResolver();
  const [[accountA, [repoAReg, repoBReg]]] = createTestInstallationAccounts([
    "Organization",
    100,
    "account-a",
    ["repo-a", "repo-b"],
  ]);
  const [[appA, [appAInstallationA]]] = createTestApps([
    "App A",
    {},
    [[accountA, "selected"]],
  ]);
  const repoRegistry = createTestRepoRegistry();
  const appRegistry = createTestAppRegistry(repoRegistry, {
    app: appA,
    provisioner: true,
    installations: [[appAInstallationA, [repoAReg, repoBReg]]],
  });
  const createProvisionRequest = createProvisionRequestFactory(
    declarationRegistry,
    appRegistry,
    repoRegistry,
    environmentResolver,
  );

  const tokenDecA = createTestTokenDec({ shared: true });
  declarationRegistry.registerDeclaration(repoA, "token-a", tokenDecA);
  environmentResolver.registerEnvironments(repoA, ["prod"]);
  environmentResolver.registerEnvironments(repoB, ["dev"]);

  const request = await createProvisionRequest(
    repoA,
    "SECRET_A",
    createTestSecretDec({
      token: normalizeTokenReference(repoA, "token-a"),
      github: {
        repos: {
          "account-a/repo-*": { environments: ["prod", "staging"] },
          "account-a/missing": { environments: ["prod"] },
        },
      },
    }),
  );

  expect(
    request.unresolvedPatterns.map((record) =>
      record.scope === "environment"
        ? [
            record.scope,
            record.repo.repo,
            record.pattern.toString(),
            record.isConfigIssue,
          ]
        : [record.scope, record.pattern.toString(), record.isConfigIssue],
    ),
  ).toStrictEqual([
    ["repo", "account-a/missing", true],
    ["environment", "repo-a", "staging", true],
    ["environment", "repo-b", "prod", false],
    ["environment", "repo-b", "staging", true],
  ]);
});

it("reports unresolved self-repo environments", async () => {
  const repoA: RepoReference = { account: "account-a", repo: "repo-a" };

  const declarationRegistry = createTokenDeclarationRegistry();
  const environmentResolver = createTestEnvironmentResolver();
  const [[accountA, reposA]] = createTestInstallationAccounts([
    "Organization",
    100,
    "account-a",
    ["repo-a"],
  ]);
  const [[appA, [appAInstallationA]]] = createTestApps([
    "App A",
    {},
    [[accountA, "selected"]],
  ]);
  const repoRegistry = createTestRepoRegistry();
  const appRegistry = createTestAppRegistry(repoRegistry, {
    app: appA,
    provisioner: true,
    installations: [[appAInstallationA, reposA]],
  });
  const createProvisionRequest = createProvisionRequestFactory(
    declarationRegistry,
    appRegistry,
    repoRegistry,
    environmentResolver,
  );

  const tokenDecA = createTestTokenDec({ shared: true });
  declarationRegistry.registerDeclaration(repoA, "token-a", tokenDecA);
  environmentResolver.registerEnvironments(repoA, ["prod"]);

  const request = await createProvisionRequest(
    repoA,
    "SECRET_A",
    createTestSecretDec({
      token: normalizeTokenReference(repoA, "token-a"),
      github: { repo: { environments: ["prod", "staging"] } },
    }),
  );

  expect(
    request.unresolvedPatterns.map((record) =>
      record.scope === "environment"
        ? [
            record.scope,
            record.repo.repo,
            record.pattern.toString(),
            record.isConfigIssue,
          ]
        : [record.scope],
    ),
  ).toStrictEqual([["environment", "repo-a", "staging", true]]);
});

it("deduplicates environment records for overlapping repo patterns", async () => {
  const repoA: RepoReference = { account: "account-a", repo: "repo-a" };

  const declarationRegistry = createTokenDeclarationRegistry();
  const environmentResolver = createTestEnvironmentResolver();
  const [[accountA, reposA]] = createTestInstallationAccounts([
    "Organization",
    100,
    "account-a",
    ["repo-a"],
  ]);
  const [[appA, [appAInstallationA]]] = createTestApps([
    "App A",
    {},
    [[accountA, "selected"]],
  ]);
  const repoRegistry = createTestRepoRegistry();
  const appRegistry = createTestAppRegistry(repoRegistry, {
    app: appA,
    provisioner: true,
    installations: [[appAInstallationA, reposA]],
  });
  const createProvisionRequest = createProvisionRequestFactory(
    declarationRegistry,
    appRegistry,
    repoRegistry,
    environmentResolver,
  );

  const tokenDecA = createTestTokenDec({ shared: true });
  declarationRegistry.registerDeclaration(repoA, "token-a", tokenDecA);
  environmentResolver.registerEnvironments(repoA, ["prod"]);

  const request = await createProvisionRequest(
    repoA,
    "SECRET_A",
    createTestSecretDec({
      token: normalizeTokenReference(repoA, "token-a"),
      github: {
        repos: {
          "*/*": { environments: ["staging"] },
          "account-a/repo-a": { environments: ["staging"] },
        },
      },
    }),
  );

  expect(request.unresolvedPatterns).toHaveLength(1);
  expect(request.unresolvedPatterns[0].scope).toBe("environment");
  expect(request.unresolvedPatterns[0].pattern.toString()).toBe("staging");
  expect(request.unresolvedPatterns[0].isConfigIssue).toBe(true);
});

it("reports unresolved token declaration repo patterns for a referencing secret without targets", async () => {
  const repoA: RepoReference = { account: "account-a", repo: "repo-a" };
  const repoX: RepoReference = { account: "account-x", repo: "repo-x" };

  const declarationRegistry = createTokenDeclarationRegistry();
  const [[accountA, reposA], [accountX, reposX]] =
    createTestInstallationAccounts(
      ["Organization", 100, "account-a", ["repo-a"]],
      ["Organization", 200, "account-x", ["repo-x"]],
    );
  const [[appA, [appAInstallationA, appAInstallationX]]] = createTestApps([
    "App A",
    {},
    [
      [accountA, "selected"],
      [accountX, "selected"],
    ],
  ]);
  const repoRegistry = createTestRepoRegistry();
  const appRegistry = createTestAppRegistry(repoRegistry, {
    app: appA,
    issuer: ["role-a"],
    provisioner: true,
    installations: [
      [appAInstallationA, reposA],
      [appAInstallationX, reposX],
    ],
  });
  const createProvisionRequest = createProvisionRequestFactory(
    declarationRegistry,
    appRegistry,
    repoRegistry,
    createTestEnvironmentResolver(),
  );

  declarationRegistry.registerDeclaration(
    repoA,
    "token-a",
    createTestTokenDec({
      shared: true,
      account: "account-a",
      repos: ["repo-a", "missing", "missing-*", "missing"],
    }),
  );
  declarationRegistry.registerDeclaration(
    repoA,
    "token-b",
    createTestTokenDec({
      shared: true,
      account: "account-a",
      repos: ["unreferenced-missing"],
    }),
  );

  const request = await createProvisionRequest(
    repoX,
    "SECRET_A",
    createTestSecretDec({
      token: normalizeTokenReference(repoA, "token-a"),
    }),
  );

  expect(
    request.unresolvedPatterns.map((record) =>
      record.scope === "tokenRepo"
        ? [
            record.scope,
            record.token,
            record.account,
            record.pattern.toString(),
            record.isConfigIssue,
          ]
        : [record.scope],
    ),
  ).toStrictEqual([
    ["tokenRepo", "account-a/repo-a.token-a", "account-a", "missing", true],
    ["tokenRepo", "account-a/repo-a.token-a", "account-a", "missing-*", false],
  ]);
});
