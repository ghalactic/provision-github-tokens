import { RequestError } from "@octokit/request-error";
import { join } from "node:path";
import { expect, it } from "vitest";
import { testContext } from "../test/context.js";
import {
  createTestSecretDec,
  createTestTokenDec,
} from "../test/declaration.js";
import { createTestInstallationRegistration } from "../test/github-api.js";
import {
  createTestAccountProvisionRequestTarget,
  createTestEnvironmentProvisionRequestTarget,
  createTestProvisionRequest,
  createTestRepoProvisionRequestTarget,
} from "../test/provision-request.js";
import {
  createTestProvisionAuthResult,
  createTestProvisionAuthTargetResult,
  createTestProvisionAuthTargetRuleResult,
  createTestProvisionFailedResult,
  createTestProvisionedResult,
  createTestTokenAuthResult,
  createTestTokenCreationCreatedResult,
} from "../test/result.js";
import { ValidateError } from "./config/validation.js";
import { parseYaml } from "./config/yaml.js";
import {
  CONFIG_ISSUE_DASHBOARD_TITLE,
  FAILURE_DASHBOARD_TITLE,
  UNRESOLVED_PATTERN_DASHBOARD_TITLE,
  renderConfigIssueDashboard,
  renderFailureDashboard,
} from "./dashboard.js";
import { createGitHubPattern } from "./github-pattern.js";
import { toMarkdown } from "./markdown.js";
import { createNamePattern } from "./name-pattern.js";
import type {
  ProvisionAuthResult,
  ProvisionAuthTargetResult,
} from "./type/provision-auth-result.js";
import type { ProvisionResult } from "./type/provision-result.js";
import type { TokenAuthResult } from "./type/token-auth-result.js";
import type { TokenCreationResult } from "./type/token-creation-result.js";

const fixturesPath = join(import.meta.dirname, "testdata/dashboard");

it("renders a failure dashboard for a secret that failed to create", async () => {
  const accountAActionsTarget = createTestAccountProvisionRequestTarget(
    "actions",
    "account-a",
    "private",
  );

  const tokenAuthResult = createTestTokenAuthResult({
    request: {
      consumer: { account: "account-a" },
      repos: "all",
      tokenDec: createTestTokenDec({
        as: "role-a",
        permissions: { contents: "write" },
      }),
    },
    have: { contents: "write" },
    maxWant: "write",
  });

  const targetResult = createTestProvisionAuthTargetResult({
    target: accountAActionsTarget,
    tokenAuthResult,
  });

  const secret = createTestProvisionAuthResult({
    request: createTestProvisionRequest({
      requester: { account: "account-x", repo: "repo-x" },
      tokenDec: tokenAuthResult.request.tokenDec,
      secretDec: createTestSecretDec({
        token: "account-a/repo-a.token-a",
        github: { accounts: { "account-a": { actions: "private" } } },
      }),
      to: [accountAActionsTarget],
    }),
    results: [targetResult],
  });

  const tokenCreationResults = new Map<TokenAuthResult, TokenCreationResult>([
    [tokenAuthResult, { type: "NO_ISSUER" }],
  ]);

  const provisionResults = new Map<
    ProvisionAuthResult,
    Map<ProvisionAuthTargetResult, ProvisionResult>
  >([
    [
      secret,
      new Map<ProvisionAuthTargetResult, ProvisionResult>([
        [targetResult, { type: "NO_TOKEN" }],
      ]),
    ],
  ]);

  const issue = renderFailureDashboard(
    testContext,
    [secret],
    [tokenAuthResult],
    tokenCreationResults,
    provisionResults,
  );

  expect(issue.title).toBe(FAILURE_DASHBOARD_TITLE);
  await expect(toMarkdown(issue.body)).toMatchFileSnapshot(
    join(fixturesPath, "token-creation-failed.md"),
  );
});

it("renders a failure dashboard with multiple secrets and request errors", async () => {
  const accountAActionsTarget = createTestAccountProvisionRequestTarget(
    "actions",
    "account-a",
    "private",
  );
  const accountBActionsTarget = createTestAccountProvisionRequestTarget(
    "actions",
    "account-b",
    "private",
  );

  const tokenAuthResult = createTestTokenAuthResult({
    request: {
      consumer: { account: "account-a" },
      repos: "all",
      tokenDec: createTestTokenDec({ permissions: { contents: "read" } }),
    },
    have: { contents: "read" },
    maxWant: "read",
  });

  const targetResultA = createTestProvisionAuthTargetResult({
    target: accountAActionsTarget,
    tokenAuthResult,
  });

  const targetResultB = createTestProvisionAuthTargetResult({
    target: accountBActionsTarget,
    tokenAuthResult,
  });

  const secretA = createTestProvisionAuthResult({
    request: createTestProvisionRequest({
      requester: { account: "account-x", repo: "repo-x" },
      tokenDec: tokenAuthResult.request.tokenDec,
      secretDec: createTestSecretDec({
        token: "account-a/repo-a.token-a",
        github: { accounts: { "account-a": { actions: "private" } } },
      }),
      to: [accountAActionsTarget],
    }),
    results: [targetResultA],
  });

  const secretB = createTestProvisionAuthResult({
    request: createTestProvisionRequest({
      requester: { account: "account-x", repo: "repo-x" },
      tokenDec: tokenAuthResult.request.tokenDec,
      secretDec: createTestSecretDec({
        token: "account-a/repo-a.token-b",
        github: {
          accounts: {
            "account-a": { actions: "private" },
            "account-b": { actions: "private" },
          },
        },
      }),
      name: "SECRET_B",
      to: [accountAActionsTarget, accountBActionsTarget],
    }),
    results: [targetResultA, targetResultB],
  });

  const tokenCreationResults = new Map<TokenAuthResult, TokenCreationResult>([
    [
      tokenAuthResult,
      createTestTokenCreationCreatedResult({
        token: { token: "<token-a>", expires_at: "2001-02-03T04:05:06Z" },
      }),
    ],
  ]);

  const requestError = new RequestError("boom", 500, {
    request: { method: "POST", url: "https://api.example.com/", headers: {} },
    response: {
      url: "https://api.example.com/",
      status: 500,
      headers: {},
      data: { message: "boom", documentation_url: "https://docs.example.com/" },
    },
  });

  const provisionResults = new Map<
    ProvisionAuthResult,
    Map<ProvisionAuthTargetResult, ProvisionResult>
  >([
    [
      secretA,
      new Map<ProvisionAuthTargetResult, ProvisionResult>([
        [targetResultA, createTestProvisionedResult()],
      ]),
    ],
    [
      secretB,
      new Map<ProvisionAuthTargetResult, ProvisionResult>([
        [targetResultA, createTestProvisionedResult()],
        [
          targetResultB,
          createTestProvisionFailedResult([
            {
              type: "REQUEST_ERROR",
              provisioner: createTestInstallationRegistration(),
              error: requestError,
            },
          ]),
        ],
      ]),
    ],
  ]);

  const issue = renderFailureDashboard(
    testContext,
    [secretA, secretB],
    [tokenAuthResult],
    tokenCreationResults,
    provisionResults,
  );

  expect(issue.title).toBe(FAILURE_DASHBOARD_TITLE);
  await expect(toMarkdown(issue.body)).toMatchFileSnapshot(
    join(fixturesPath, "multiple-secrets.md"),
  );
});

it("renders a conflict for an account secret", async () => {
  const target = createTestAccountProvisionRequestTarget(
    "actions",
    "account-a",
    "private",
  );
  const tokenAuthResult = createTestTokenAuthResult();
  const targetResult = createTestProvisionAuthTargetResult({
    target,
    tokenAuthResult,
  });
  targetResult.isAllowed = false;
  targetResult.conflict = {
    participants: [
      {
        requester: { account: "account-c", repo: "repo-c" },
        name: "SECRET_A",
        token: "account-c/repo-c.token",
      },
    ],
  };
  const secret = createTestProvisionAuthResult({
    request: createTestProvisionRequest({
      requester: { account: "account-b", repo: "repo-b" },
      secretDec: createTestSecretDec({ token: "account-b/repo-b.token" }),
      to: [target],
    }),
    results: [targetResult],
  });
  secret.isAllowed = false;

  const provisionResults = new Map<
    ProvisionAuthResult,
    Map<ProvisionAuthTargetResult, ProvisionResult>
  >([
    [
      secret,
      new Map<ProvisionAuthTargetResult, ProvisionResult>([
        [targetResult, { type: "NOT_ALLOWED" }],
      ]),
    ],
  ]);

  const issue = renderFailureDashboard(
    testContext,
    [secret],
    [tokenAuthResult],
    new Map(),
    provisionResults,
  );

  expect(issue.title).toBe(FAILURE_DASHBOARD_TITLE);
  await expect(toMarkdown(issue.body)).toMatchFileSnapshot(
    join(fixturesPath, "conflict-account.md"),
  );
});

it("renders a conflict for a repo secret", async () => {
  const target = createTestRepoProvisionRequestTarget(
    "actions",
    "account-a",
    "repo-a",
    "private",
  );
  const tokenAuthResult = createTestTokenAuthResult();
  const targetResult = createTestProvisionAuthTargetResult({
    target,
    tokenAuthResult,
  });
  targetResult.isAllowed = false;
  targetResult.conflict = {
    participants: [
      {
        requester: { account: "account-c", repo: "repo-c" },
        name: "SECRET_A",
        token: "account-c/repo-c.token",
      },
    ],
  };
  const secret = createTestProvisionAuthResult({
    request: createTestProvisionRequest({
      requester: { account: "account-b", repo: "repo-b" },
      secretDec: createTestSecretDec({ token: "account-b/repo-b.token" }),
      to: [target],
    }),
    results: [targetResult],
  });
  secret.isAllowed = false;

  const provisionResults = new Map<
    ProvisionAuthResult,
    Map<ProvisionAuthTargetResult, ProvisionResult>
  >([
    [
      secret,
      new Map<ProvisionAuthTargetResult, ProvisionResult>([
        [targetResult, { type: "NOT_ALLOWED" }],
      ]),
    ],
  ]);

  const issue = renderFailureDashboard(
    testContext,
    [secret],
    [tokenAuthResult],
    new Map(),
    provisionResults,
  );

  expect(issue.title).toBe(FAILURE_DASHBOARD_TITLE);
  await expect(toMarkdown(issue.body)).toMatchFileSnapshot(
    join(fixturesPath, "conflict-repo.md"),
  );
});

it("renders a conflict for an environment secret", async () => {
  const target = createTestEnvironmentProvisionRequestTarget(
    "account-a",
    "repo-a",
    "production",
    "private",
  );
  const tokenAuthResult = createTestTokenAuthResult();
  const targetResult = createTestProvisionAuthTargetResult({
    target,
    tokenAuthResult,
  });
  targetResult.isAllowed = false;
  targetResult.conflict = {
    participants: [
      {
        requester: { account: "account-c", repo: "repo-c" },
        name: "SECRET_A",
        token: "account-c/repo-c.token",
      },
    ],
  };
  const secret = createTestProvisionAuthResult({
    request: createTestProvisionRequest({
      requester: { account: "account-b", repo: "repo-b" },
      secretDec: createTestSecretDec({ token: "account-b/repo-b.token" }),
      to: [target],
    }),
    results: [targetResult],
  });
  secret.isAllowed = false;

  const provisionResults = new Map<
    ProvisionAuthResult,
    Map<ProvisionAuthTargetResult, ProvisionResult>
  >([
    [
      secret,
      new Map<ProvisionAuthTargetResult, ProvisionResult>([
        [targetResult, { type: "NOT_ALLOWED" }],
      ]),
    ],
  ]);

  const issue = renderFailureDashboard(
    testContext,
    [secret],
    [tokenAuthResult],
    new Map(),
    provisionResults,
  );

  expect(issue.title).toBe(FAILURE_DASHBOARD_TITLE);
  await expect(toMarkdown(issue.body)).toMatchFileSnapshot(
    join(fixturesPath, "conflict-environment.md"),
  );
});

it("renders a conflict after an account secret's selected repos", async () => {
  const target = createTestAccountProvisionRequestTarget(
    "actions",
    "account-a",
    {
      patterns: ["repo-*"],
      repos: [
        {
          ref: { account: "account-a", repo: "repo-a" },
          id: 1,
          visibility: "private",
          customProperties: {},
        },
        {
          ref: { account: "account-a", repo: "repo-b" },
          id: 2,
          visibility: "private",
          customProperties: {},
        },
      ],
    },
  );
  const selectedRepoRule = createTestProvisionAuthTargetRuleResult();
  const tokenAuthResult = createTestTokenAuthResult();
  const targetResult = createTestProvisionAuthTargetResult({
    target,
    tokenAuthResult,
    selectedRepos: {
      results: {
        "account-a/repo-a": {
          rules: [selectedRepoRule],
          have: "allow",
          isAllowed: true,
          visibility: "private",
          customProperties: {},
        },
        "account-a/repo-b": {
          rules: [selectedRepoRule],
          have: "allow",
          isAllowed: true,
          visibility: "private",
          customProperties: {},
        },
      },
      isMatched: true,
    },
  });
  targetResult.isAllowed = false;
  targetResult.conflict = {
    participants: [
      {
        requester: { account: "account-c", repo: "repo-c" },
        name: "SECRET_A",
        token: "account-c/repo-c.token",
      },
    ],
  };
  const secret = createTestProvisionAuthResult({
    request: createTestProvisionRequest({
      requester: { account: "account-b", repo: "repo-b" },
      secretDec: createTestSecretDec({ token: "account-b/repo-b.token" }),
      to: [target],
    }),
    results: [targetResult],
  });
  secret.isAllowed = false;

  const provisionResults = new Map<
    ProvisionAuthResult,
    Map<ProvisionAuthTargetResult, ProvisionResult>
  >([
    [
      secret,
      new Map<ProvisionAuthTargetResult, ProvisionResult>([
        [targetResult, { type: "NOT_ALLOWED" }],
      ]),
    ],
  ]);

  const issue = renderFailureDashboard(
    testContext,
    [secret],
    [tokenAuthResult],
    new Map(),
    provisionResults,
  );

  expect(issue.title).toBe(FAILURE_DASHBOARD_TITLE);
  await expect(toMarkdown(issue.body)).toMatchFileSnapshot(
    join(fixturesPath, "conflict-selected-repos.md"),
  );
});

it("renders a conflict with multiple declarations", async () => {
  const target = createTestAccountProvisionRequestTarget(
    "actions",
    "account-a",
    "private",
  );
  const tokenAuthResult = createTestTokenAuthResult();
  const targetResult = createTestProvisionAuthTargetResult({
    target,
    tokenAuthResult,
  });
  targetResult.isAllowed = false;
  targetResult.conflict = {
    participants: [
      {
        requester: { account: "account-a", repo: "repo-a" },
        name: "SECRET_A",
        token: "account-a/repo-a.token",
      },
      {
        requester: { account: "account-c", repo: "repo-c" },
        name: "SECRET_A",
        token: "account-c/repo-c.token",
      },
    ],
  };
  const secret = createTestProvisionAuthResult({
    request: createTestProvisionRequest({
      requester: { account: "account-b", repo: "repo-b" },
      secretDec: createTestSecretDec({ token: "account-b/repo-b.token" }),
      to: [target],
    }),
    results: [targetResult],
  });
  secret.isAllowed = false;

  const provisionResults = new Map<
    ProvisionAuthResult,
    Map<ProvisionAuthTargetResult, ProvisionResult>
  >([
    [
      secret,
      new Map<ProvisionAuthTargetResult, ProvisionResult>([
        [targetResult, { type: "NOT_ALLOWED" }],
      ]),
    ],
  ]);

  const issue = renderFailureDashboard(
    testContext,
    [secret],
    [tokenAuthResult],
    new Map(),
    provisionResults,
  );

  expect(issue.title).toBe(FAILURE_DASHBOARD_TITLE);
  await expect(toMarkdown(issue.body)).toMatchFileSnapshot(
    join(fixturesPath, "conflict-multiple-participants.md"),
  );
});

it("renders a config issue dashboard for root-level errors", async () => {
  const issue = renderConfigIssueDashboard(testContext, {
    requester: { account: "account-x", repo: "repo-x" },
    configPath: ".github/ghalactic/provision-github-tokens.yml",
    configSha: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    configError: new ValidateError("Invalid requester configuration", [
      {
        instancePath: "",
        schemaPath: "#",
        keyword: "type",
        params: { type: "object" },
      },
    ]),
  });

  expect(issue.title).toBe(CONFIG_ISSUE_DASHBOARD_TITLE);
  await expect(toMarkdown(issue.body)).toMatchFileSnapshot(
    join(fixturesPath, "config-issue-root.md"),
  );
});

it("skips the token creation section for a token not created this run", async () => {
  const accountAActionsTarget = createTestAccountProvisionRequestTarget(
    "actions",
    "account-a",
    "private",
  );

  const tokenAuthResult = createTestTokenAuthResult({
    request: {
      consumer: { account: "account-a" },
      repos: "all",
      tokenDec: createTestTokenDec({ permissions: { contents: "read" } }),
    },
    have: { contents: "read" },
    maxWant: "read",
  });

  const targetResult = createTestProvisionAuthTargetResult({
    target: accountAActionsTarget,
    tokenAuthResult,
  });

  const secret = createTestProvisionAuthResult({
    request: createTestProvisionRequest({
      requester: { account: "account-x", repo: "repo-x" },
      tokenDec: tokenAuthResult.request.tokenDec,
      secretDec: createTestSecretDec({
        token: "account-a/repo-a.token-a",
        github: { accounts: { "account-a": { actions: "private" } } },
      }),
      to: [accountAActionsTarget],
    }),
    results: [targetResult],
  });

  const requestError = new RequestError("boom", 500, {
    request: { method: "POST", url: "https://api.example.com/", headers: {} },
    response: {
      url: "https://api.example.com/",
      status: 500,
      headers: {},
      data: { message: "boom", documentation_url: "https://docs.example.com/" },
    },
  });

  const provisionResults = new Map<
    ProvisionAuthResult,
    Map<ProvisionAuthTargetResult, ProvisionResult>
  >([
    [
      secret,
      new Map<ProvisionAuthTargetResult, ProvisionResult>([
        [
          targetResult,
          createTestProvisionFailedResult([
            {
              type: "REQUEST_ERROR",
              provisioner: createTestInstallationRegistration(),
              error: requestError,
            },
          ]),
        ],
      ]),
    ],
  ]);

  const issue = renderFailureDashboard(
    testContext,
    [secret],
    [tokenAuthResult],
    new Map(),
    provisionResults,
  );

  expect(issue.title).toBe(FAILURE_DASHBOARD_TITLE);
  await expect(toMarkdown(issue.body)).toMatchFileSnapshot(
    join(fixturesPath, "token-creation-skipped.md"),
  );
});

it("omits the provision section for a secret missing from the provision results", async () => {
  const accountAActionsTarget = createTestAccountProvisionRequestTarget(
    "actions",
    "account-a",
    "private",
  );

  const tokenAuthResult = createTestTokenAuthResult({
    request: {
      consumer: { account: "account-a" },
      repos: "all",
      tokenDec: createTestTokenDec({
        as: "role-a",
        permissions: { contents: "write" },
      }),
    },
    have: { contents: "write" },
    maxWant: "write",
  });

  const targetResult = createTestProvisionAuthTargetResult({
    target: accountAActionsTarget,
    tokenAuthResult,
  });

  const secret = createTestProvisionAuthResult({
    request: createTestProvisionRequest({
      requester: { account: "account-x", repo: "repo-x" },
      tokenDec: tokenAuthResult.request.tokenDec,
      secretDec: createTestSecretDec({
        token: "account-a/repo-a.token-a",
        github: { accounts: { "account-a": { actions: "private" } } },
      }),
      to: [accountAActionsTarget],
    }),
    results: [targetResult],
  });

  const tokenCreationResults = new Map<TokenAuthResult, TokenCreationResult>([
    [tokenAuthResult, { type: "NO_ISSUER" }],
  ]);

  const issue = renderFailureDashboard(
    testContext,
    [secret],
    [tokenAuthResult],
    tokenCreationResults,
    new Map(),
  );

  expect(issue.title).toBe(FAILURE_DASHBOARD_TITLE);
  await expect(toMarkdown(issue.body)).toMatchFileSnapshot(
    join(fixturesPath, "provision-section-omitted.md"),
  );
});

it("renders a config issue dashboard", async () => {
  const issue = renderConfigIssueDashboard(testContext, {
    requester: { account: "account-x", repo: "repo-x" },
    configPath: ".github/ghalactic/provision-github-tokens.yml",
    configSha: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    configError: new ValidateError("Invalid requester configuration", [
      {
        instancePath: "",
        schemaPath: "#/additionalProperties",
        keyword: "additionalProperties",
        params: {
          additionalProperty: "foo",
        },
        message: "must NOT have additional properties",
      },
      {
        instancePath: "/tokens/token-a",
        schemaPath: "#/properties/tokens/additionalProperties",
        keyword: "additionalProperties",
        params: {
          additionalProperty: "missing-roles",
        },
        message: "must NOT have additional properties",
      },
      {
        instancePath: "/provision/secrets/SECRET_A/github",
        schemaPath: "#/definitions/requesterGithub/additionalProperties",
        keyword: "additionalProperties",
        params: { additionalProperty: "repositories" },
        message: "must NOT have additional properties",
      },
      {
        instancePath: "/provision/secrets",
        schemaPath: "#/properties/provision/required",
        keyword: "required",
        params: { missingProperty: "secrets" },
        message: "must have required property 'secrets'",
      },
    ]),
  });

  expect(issue.title).toBe(CONFIG_ISSUE_DASHBOARD_TITLE);
  await expect(toMarkdown(issue.body)).toMatchFileSnapshot(
    join(fixturesPath, "config-issue.md"),
  );
});

it("renders only the intro and run link when there are no results", async () => {
  const issue = renderFailureDashboard(
    testContext,
    [],
    [],
    new Map(),
    new Map(),
  );

  expect(issue.title).toBe(FAILURE_DASHBOARD_TITLE);
  await expect(toMarkdown(issue.body)).toMatchFileSnapshot(
    join(fixturesPath, "failure-dashboard-no-results.md"),
  );
});

it("renders a config issue dashboard for a non-validation error", async () => {
  const issue = renderConfigIssueDashboard(testContext, {
    requester: { account: "account-x", repo: "repo-x" },
    configPath: ".github/ghalactic/provision-github-tokens.yml",
    configSha: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    configError: new Error("<error>"),
  });

  expect(issue.title).toBe(CONFIG_ISSUE_DASHBOARD_TITLE);
  await expect(toMarkdown(issue.body)).toMatchFileSnapshot(
    join(fixturesPath, "config-issue-error.md"),
  );
});

it("renders a config issue dashboard for invalid YAML", async () => {
  let error: unknown;

  try {
    parseYaml(
      {},
      "a: [1, 2\nb: {c: 1\n",
      "account-x/repo-x/.github/ghalactic/provision-github-tokens.yml",
    );
  } catch (cause) {
    error = cause;
  }

  const issue = renderConfigIssueDashboard(testContext, {
    requester: { account: "account-x", repo: "repo-x" },
    configPath: ".github/ghalactic/provision-github-tokens.yml",
    configSha: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    configError: error as Error,
  });

  expect(issue.title).toBe(CONFIG_ISSUE_DASHBOARD_TITLE);
  await expect(toMarkdown(issue.body)).toMatchFileSnapshot(
    join(fixturesPath, "config-issue-yaml.md"),
  );
});

it("renders invalid YAML without parse errors", async () => {
  let error: unknown;

  try {
    // Valid syntax, but resolution fails, so the parser surfaces no errors.
    parseYaml(
      {},
      "a: *x\n",
      "account-x/repo-x/.github/ghalactic/provision-github-tokens.yml",
    );
  } catch (cause) {
    error = cause;
  }

  const issue = renderConfigIssueDashboard(testContext, {
    requester: { account: "account-x", repo: "repo-x" },
    configPath: ".github/ghalactic/provision-github-tokens.yml",
    configSha: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    configError: error as Error,
  });

  expect(issue.title).toBe(CONFIG_ISSUE_DASHBOARD_TITLE);
  await expect(toMarkdown(issue.body)).toMatchFileSnapshot(
    join(fixturesPath, "config-issue-yaml-unresolved.md"),
  );
});

it("omits token sections when authorization has no token result", () => {
  const target = createTestAccountProvisionRequestTarget(
    "actions",
    "account-a",
    "private",
  );
  const targetResult: ProvisionAuthTargetResult = {
    ...createTestProvisionAuthTargetResult({ target }),
    tokenAuthResult: undefined,
    isTokenAllowed: false,
    isAllowed: false,
  };
  const secret = createTestProvisionAuthResult({
    isAllowed: false,
    request: createTestProvisionRequest({ to: [target] }),
    results: [targetResult],
  });

  const issue = renderFailureDashboard(
    testContext,
    [secret],
    [],
    new Map(),
    new Map(),
  );

  expect(toMarkdown(issue.body)).toContain("## Request authorization");
  expect(toMarkdown(issue.body)).not.toContain("## Token creation");
  expect(toMarkdown(issue.body)).not.toContain("### Token");
});

it("renders unresolved patterns with a config issue title", async () => {
  const target = createTestAccountProvisionRequestTarget(
    "actions",
    "account-a",
    "private",
  );
  const tokenAuthResult = createTestTokenAuthResult();
  const targetResult = createTestProvisionAuthTargetResult({
    target,
    tokenAuthResult,
  });
  const secret = createTestProvisionAuthResult({
    request: createTestProvisionRequest({
      requester: { account: "account-x", repo: "repo-x" },
      tokenDec: tokenAuthResult.request.tokenDec,
      secretDec: createTestSecretDec({
        token: "account-a/repo-a.token-a",
      }),
      to: [target],
      unresolvedPatterns: [
        {
          scope: "repo",
          pattern: createGitHubPattern("account-a/missing"),
          isConfigIssue: true,
        },
        {
          scope: "account",
          pattern: createNamePattern("missing-*"),
          isConfigIssue: false,
        },
        {
          scope: "selectedRepo",
          account: "account-a",
          pattern: createNamePattern("team-*"),
          secretTypes: ["actions", "codespaces"],
          isConfigIssue: false,
        },
        {
          scope: "environment",
          repo: { account: "account-a", repo: "repo-b" },
          pattern: createNamePattern("staging"),
          isConfigIssue: false,
        },
        {
          scope: "tokenRepo",
          token: "account-a/repo-a.token-a",
          account: "account-a",
          pattern: createNamePattern("api-*"),
          isConfigIssue: false,
        },
      ],
    }),
    results: [targetResult],
  });

  const provisionResults = new Map<
    ProvisionAuthResult,
    Map<ProvisionAuthTargetResult, ProvisionResult>
  >([
    [
      secret,
      new Map<ProvisionAuthTargetResult, ProvisionResult>([
        [targetResult, createTestProvisionedResult()],
      ]),
    ],
  ]);

  const issue = renderFailureDashboard(
    testContext,
    [secret],
    [tokenAuthResult],
    new Map(),
    provisionResults,
  );

  expect(issue.title).toBe(UNRESOLVED_PATTERN_DASHBOARD_TITLE);
  await expect(toMarkdown(issue.body)).toMatchFileSnapshot(
    join(fixturesPath, "unresolved-patterns.md"),
  );
});

it("uses the failure title when a config issue and a write failure occur", () => {
  const target = createTestAccountProvisionRequestTarget(
    "actions",
    "account-a",
    "private",
  );
  const tokenAuthResult = createTestTokenAuthResult();
  const targetResult = createTestProvisionAuthTargetResult({
    target,
    tokenAuthResult,
  });
  const secret = createTestProvisionAuthResult({
    request: createTestProvisionRequest({
      requester: { account: "account-x", repo: "repo-x" },
      to: [target],
      unresolvedPatterns: [
        {
          scope: "repo",
          pattern: createGitHubPattern("account-a/missing"),
          isConfigIssue: true,
        },
      ],
    }),
    results: [targetResult],
  });

  const provisionResults = new Map<
    ProvisionAuthResult,
    Map<ProvisionAuthTargetResult, ProvisionResult>
  >([
    [
      secret,
      new Map<ProvisionAuthTargetResult, ProvisionResult>([
        [targetResult, { type: "NO_TOKEN" }],
      ]),
    ],
  ]);

  const issue = renderFailureDashboard(
    testContext,
    [secret],
    [tokenAuthResult],
    new Map(),
    provisionResults,
  );

  expect(issue.title).toBe(FAILURE_DASHBOARD_TITLE);
});

it("uses the config issue title when unresolved patterns explain missing targets", () => {
  const secret = createTestProvisionAuthResult({
    request: createTestProvisionRequest({
      requester: { account: "account-x", repo: "repo-x" },
      to: [],
      unresolvedPatterns: [
        {
          scope: "repo",
          pattern: createGitHubPattern("account-a/missing"),
          isConfigIssue: true,
        },
      ],
    }),
    results: [],
    isMissingTargets: true,
  });

  const issue = renderFailureDashboard(
    testContext,
    [secret],
    [],
    new Map(),
    new Map([[secret, new Map<ProvisionAuthTargetResult, ProvisionResult>()]]),
  );

  expect(issue.title).toBe(UNRESOLVED_PATTERN_DASHBOARD_TITLE);
});

it("uses the failure title when missing targets have no unresolved patterns", () => {
  const secret = createTestProvisionAuthResult({
    request: createTestProvisionRequest({
      requester: { account: "account-x", repo: "repo-x" },
      to: [],
    }),
    results: [],
    isMissingTargets: true,
  });

  const issue = renderFailureDashboard(
    testContext,
    [secret],
    [],
    new Map(),
    new Map([[secret, new Map<ProvisionAuthTargetResult, ProvisionResult>()]]),
  );

  expect(issue.title).toBe(FAILURE_DASHBOARD_TITLE);
});
