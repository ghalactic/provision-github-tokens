import { join } from "node:path";
import { expect, it } from "vitest";
import {
  createTestSecretDec,
  createTestTokenDec,
} from "../test/declaration.js";
import {
  createTestAccountProvisionRequestTarget,
  createTestProvisionRequest,
  createTestRepoProvisionRequestTarget,
} from "../test/provision-request.js";
import { createTestTokenAuthorizer } from "../test/token-authorizer.js";
import { createTestTokenRequestFactory } from "../test/token-request.js";
import { createGitHubPattern } from "./github-pattern.js";
import { toMarkdown } from "./markdown.js";
import { createNamePattern } from "./name-pattern.js";
import { createMarkdownProvisionAuthExplainer } from "./provision-auth-explainer/markdown.js";
import { createTextProvisionAuthExplainer } from "./provision-auth-explainer/text.js";
import { createProvisionAuthorizer } from "./provision-authorizer.js";

const fixturesPath = join(
  import.meta.dirname,
  "testdata/provision-authorizer/general",
);

it("supports multiple secrets per rule", async () => {
  const createTokenRequest = createTestTokenRequestFactory();
  const tokenAuthorizer = createTestTokenAuthorizer({ metadata: "read" });
  const authorizer = createProvisionAuthorizer(
    createTokenRequest,
    tokenAuthorizer,
    {
      rules: {
        secrets: [
          {
            secrets: ["SECRET_A", "SECRET_B"],
            requesters: ["account-x/repo-x"],
            to: {
              github: {
                account: { types: {} },
                accounts: {
                  "account-a": {
                    types: {
                      actions: {
                        allRepos: "allow",
                        privateRepos: "allow",
                        selectedRepos: "allow",
                        noRepos: "allow",
                      },
                    },
                  },
                },
                repo: { visibility: "private", types: { environments: {} } },
                repos: {},
              },
            },
          },
        ],
      },
    },
  );

  const resultA = authorizer.authorizeSecret(
    createTestProvisionRequest({
      requester: { account: "account-x", repo: "repo-x" },
      secretDec: createTestSecretDec({ token: "account-y/repo-y.token-y" }),
    }),
  );
  const resultB = authorizer.authorizeSecret(
    createTestProvisionRequest({
      requester: { account: "account-x", repo: "repo-x" },
      secretDec: createTestSecretDec({ token: "account-y/repo-y.token-y" }),
      name: "SECRET_B",
    }),
  );

  const toText = createTextProvisionAuthExplainer();
  const toMdast = createMarkdownProvisionAuthExplainer();

  expect(toText(resultA)).toMatchInlineSnapshot(`
    "✅ Repo account-x/repo-x was allowed to provision secret SECRET_A:
      ✅ Can use token declaration account-y/repo-y.token-y
      ✅ Can provision token to GitHub Actions secret in account account-a:
        ✅ Account account-a was allowed access to token #1
        ✅ Can provision to private repos based on 1 rule:
          ✅ Allowed by rule #1"
  `);
  await expect(toMarkdown(toMdast(resultA))).toMatchFileSnapshot(
    join(fixturesPath, "multiple-secrets-per-rule/a.md"),
  );
  expect(toText(resultB)).toMatchInlineSnapshot(`
    "✅ Repo account-x/repo-x was allowed to provision secret SECRET_B:
      ✅ Can use token declaration account-y/repo-y.token-y
      ✅ Can provision token to GitHub Actions secret in account account-a:
        ✅ Account account-a was allowed access to token #1
        ✅ Can provision to private repos based on 1 rule:
          ✅ Allowed by rule #1"
  `);
  await expect(toMarkdown(toMdast(resultB))).toMatchFileSnapshot(
    join(fixturesPath, "multiple-secrets-per-rule/b.md"),
  );
});

it("supports multiple targets in requests", async () => {
  const createTokenRequest = createTestTokenRequestFactory();
  const tokenAuthorizer = createTestTokenAuthorizer({ metadata: "read" });
  const authorizer = createProvisionAuthorizer(
    createTokenRequest,
    tokenAuthorizer,
    {
      rules: {
        secrets: [
          {
            secrets: ["SECRET_A"],
            requesters: ["account-x/repo-x"],
            to: {
              github: {
                account: { types: {} },
                accounts: {
                  "account-a": {
                    types: {
                      actions: {
                        allRepos: "allow",
                        privateRepos: "allow",
                        selectedRepos: "allow",
                        noRepos: "allow",
                      },
                      agents: {
                        allRepos: "allow",
                        privateRepos: "allow",
                        selectedRepos: "allow",
                        noRepos: "allow",
                      },
                      codespaces: {
                        allRepos: "allow",
                        privateRepos: "allow",
                        selectedRepos: "allow",
                        noRepos: "allow",
                      },
                    },
                  },
                },
                repo: { visibility: "private", types: { environments: {} } },
                repos: {},
              },
            },
          },
        ],
      },
    },
  );

  const resultA = authorizer.authorizeSecret(
    createTestProvisionRequest({
      requester: { account: "account-x", repo: "repo-x" },
      secretDec: createTestSecretDec({ token: "account-y/repo-y.token-y" }),
      to: [
        createTestAccountProvisionRequestTarget(
          "actions",
          "account-a",
          "private",
        ),
        createTestAccountProvisionRequestTarget(
          "agents",
          "account-a",
          "private",
        ),
        createTestAccountProvisionRequestTarget(
          "codespaces",
          "account-a",
          "private",
        ),
      ],
    }),
  );

  const toText = createTextProvisionAuthExplainer();
  const toMdast = createMarkdownProvisionAuthExplainer();

  expect(toText(resultA)).toMatchInlineSnapshot(`
    "✅ Repo account-x/repo-x was allowed to provision secret SECRET_A:
      ✅ Can use token declaration account-y/repo-y.token-y
      ✅ Can provision token to GitHub Actions secret in account account-a:
        ✅ Account account-a was allowed access to token #1
        ✅ Can provision to private repos based on 1 rule:
          ✅ Allowed by rule #1
      ✅ Can provision token to GitHub Agents secret in account account-a:
        ✅ Account account-a was allowed access to token #1
        ✅ Can provision to private repos based on 1 rule:
          ✅ Allowed by rule #1
      ✅ Can provision token to GitHub Codespaces secret in account account-a:
        ✅ Account account-a was allowed access to token #1
        ✅ Can provision to private repos based on 1 rule:
          ✅ Allowed by rule #1"
  `);
  await expect(toMarkdown(toMdast(resultA))).toMatchFileSnapshot(
    join(fixturesPath, "multiple-targets/a.md"),
  );
});

it("supports wildcards in secret names", async () => {
  const createTokenRequest = createTestTokenRequestFactory();
  const tokenAuthorizer = createTestTokenAuthorizer({ metadata: "read" });
  const authorizer = createProvisionAuthorizer(
    createTokenRequest,
    tokenAuthorizer,
    {
      rules: {
        secrets: [
          {
            secrets: ["SECRET_*"],
            requesters: ["account-x/repo-x"],
            to: {
              github: {
                account: { types: {} },
                accounts: {
                  "account-a": {
                    types: {
                      actions: {
                        allRepos: "allow",
                        privateRepos: "allow",
                        selectedRepos: "allow",
                        noRepos: "allow",
                      },
                    },
                  },
                },
                repo: { visibility: "private", types: { environments: {} } },
                repos: {},
              },
            },
          },
        ],
      },
    },
  );

  const resultA = authorizer.authorizeSecret(
    createTestProvisionRequest({
      requester: { account: "account-x", repo: "repo-x" },
      secretDec: createTestSecretDec({ token: "account-y/repo-y.token-y" }),
    }),
  );
  const resultB = authorizer.authorizeSecret(
    createTestProvisionRequest({
      requester: { account: "account-x", repo: "repo-x" },
      secretDec: createTestSecretDec({ token: "account-y/repo-y.token-y" }),
      name: "SECRET_B",
    }),
  );

  const toText = createTextProvisionAuthExplainer();
  const toMdast = createMarkdownProvisionAuthExplainer();

  expect(toText(resultA)).toMatchInlineSnapshot(`
    "✅ Repo account-x/repo-x was allowed to provision secret SECRET_A:
      ✅ Can use token declaration account-y/repo-y.token-y
      ✅ Can provision token to GitHub Actions secret in account account-a:
        ✅ Account account-a was allowed access to token #1
        ✅ Can provision to private repos based on 1 rule:
          ✅ Allowed by rule #1"
  `);
  await expect(toMarkdown(toMdast(resultA))).toMatchFileSnapshot(
    join(fixturesPath, "wildcard-secret-names/a.md"),
  );
  expect(toText(resultB)).toMatchInlineSnapshot(`
    "✅ Repo account-x/repo-x was allowed to provision secret SECRET_B:
      ✅ Can use token declaration account-y/repo-y.token-y
      ✅ Can provision token to GitHub Actions secret in account account-a:
        ✅ Account account-a was allowed access to token #1
        ✅ Can provision to private repos based on 1 rule:
          ✅ Allowed by rule #1"
  `);
  await expect(toMarkdown(toMdast(resultB))).toMatchFileSnapshot(
    join(fixturesPath, "wildcard-secret-names/b.md"),
  );
});

it("supports rule descriptions", async () => {
  const createTokenRequest = createTestTokenRequestFactory();
  const tokenAuthorizer = createTestTokenAuthorizer({ metadata: "read" });
  const authorizer = createProvisionAuthorizer(
    createTokenRequest,
    tokenAuthorizer,
    {
      rules: {
        secrets: [
          {
            description: "<description>",
            secrets: ["SECRET_A"],
            requesters: ["account-x/repo-x"],
            to: {
              github: {
                account: { types: {} },
                accounts: {
                  "account-a": {
                    types: {
                      actions: {
                        allRepos: "allow",
                        privateRepos: "allow",
                        selectedRepos: "allow",
                        noRepos: "allow",
                      },
                    },
                  },
                },
                repo: { visibility: "private", types: { environments: {} } },
                repos: {},
              },
            },
          },
        ],
      },
    },
  );

  const resultA = authorizer.authorizeSecret(
    createTestProvisionRequest({
      requester: { account: "account-x", repo: "repo-x" },
      secretDec: createTestSecretDec({ token: "account-y/repo-y.token-y" }),
    }),
  );

  const toText = createTextProvisionAuthExplainer();
  const toMdast = createMarkdownProvisionAuthExplainer();

  expect(toText(resultA)).toMatchInlineSnapshot(`
    "✅ Repo account-x/repo-x was allowed to provision secret SECRET_A:
      ✅ Can use token declaration account-y/repo-y.token-y
      ✅ Can provision token to GitHub Actions secret in account account-a:
        ✅ Account account-a was allowed access to token #1
        ✅ Can provision to private repos based on 1 rule:
          ✅ Allowed by rule #1: "<description>""
  `);
  await expect(toMarkdown(toMdast(resultA))).toMatchFileSnapshot(
    join(fixturesPath, "rule-descriptions/a.md"),
  );
});

it("allows secrets when a later rule allows access that a previous rule denied", async () => {
  const createTokenRequest = createTestTokenRequestFactory();
  const tokenAuthorizer = createTestTokenAuthorizer({ metadata: "read" });
  const authorizer = createProvisionAuthorizer(
    createTokenRequest,
    tokenAuthorizer,
    {
      rules: {
        secrets: [
          {
            secrets: ["SECRET_A"],
            requesters: ["account-x/repo-x"],
            to: {
              github: {
                account: { types: {} },
                accounts: {
                  "*": {
                    types: {
                      actions: {
                        allRepos: "deny",
                        privateRepos: "deny",
                        selectedRepos: "deny",
                        noRepos: "deny",
                      },
                    },
                  },
                },
                repo: { visibility: "private", types: { environments: {} } },
                repos: {
                  "*/*": {
                    visibility: "private",
                    types: {
                      actions: "deny",
                      environments: {},
                    },
                  },
                },
              },
            },
          },
          {
            secrets: ["SECRET_A"],
            requesters: ["account-x/repo-x"],
            to: {
              github: {
                account: { types: {} },
                accounts: {
                  "*": {
                    types: {
                      actions: {
                        allRepos: "allow",
                        privateRepos: "allow",
                        selectedRepos: "allow",
                        noRepos: "allow",
                      },
                    },
                  },
                },
                repo: { visibility: "private", types: { environments: {} } },
                repos: {
                  "*/*": {
                    visibility: "private",
                    types: {
                      actions: "allow",
                      environments: {},
                    },
                  },
                },
              },
            },
          },
        ],
      },
    },
  );

  const resultA = authorizer.authorizeSecret(
    createTestProvisionRequest({
      requester: { account: "account-x", repo: "repo-x" },
      secretDec: createTestSecretDec({ token: "account-y/repo-y.token-y" }),
    }),
  );
  const resultB = authorizer.authorizeSecret(
    createTestProvisionRequest({
      requester: { account: "account-x", repo: "repo-x" },
      secretDec: createTestSecretDec({ token: "account-y/repo-y.token-y" }),
      to: [
        createTestRepoProvisionRequestTarget(
          "actions",
          "account-a",
          "repo-a",
          "private",
        ),
      ],
    }),
  );

  const toText = createTextProvisionAuthExplainer();
  const toMdast = createMarkdownProvisionAuthExplainer();

  expect(toText(resultA)).toMatchInlineSnapshot(`
    "✅ Repo account-x/repo-x was allowed to provision secret SECRET_A:
      ✅ Can use token declaration account-y/repo-y.token-y
      ✅ Can provision token to GitHub Actions secret in account account-a:
        ✅ Account account-a was allowed access to token #1
        ✅ Can provision to private repos based on 2 rules:
          ❌ Denied by rule #1
          ✅ Allowed by rule #2"
  `);
  await expect(toMarkdown(toMdast(resultA))).toMatchFileSnapshot(
    join(fixturesPath, "allowed-after-denied/a.md"),
  );
  expect(toText(resultB)).toMatchInlineSnapshot(`
    "✅ Repo account-x/repo-x was allowed to provision secret SECRET_A:
      ✅ Can use token declaration account-y/repo-y.token-y
      ✅ Can provision token to GitHub Actions secret in private repo account-a/repo-a:
        ✅ Repo account-a/repo-a was allowed access to token #2
        ✅ Can provision secret based on 2 rules:
          ❌ Denied by rule #1
          ✅ Allowed by rule #2"
  `);
  await expect(toMarkdown(toMdast(resultB))).toMatchFileSnapshot(
    join(fixturesPath, "allowed-after-denied/b.md"),
  );
});

it("doesn't allow secrets when a later rule denies access that a previous rule allowed", async () => {
  const createTokenRequest = createTestTokenRequestFactory();
  const tokenAuthorizer = createTestTokenAuthorizer({ metadata: "read" });
  const authorizer = createProvisionAuthorizer(
    createTokenRequest,
    tokenAuthorizer,
    {
      rules: {
        secrets: [
          {
            secrets: ["SECRET_A"],
            requesters: ["account-x/repo-x"],
            to: {
              github: {
                account: { types: {} },
                accounts: {
                  "*": {
                    types: {
                      actions: {
                        allRepos: "allow",
                        privateRepos: "allow",
                        selectedRepos: "allow",
                        noRepos: "allow",
                      },
                    },
                  },
                },
                repo: { visibility: "private", types: { environments: {} } },
                repos: {
                  "*/*": {
                    visibility: "private",
                    types: {
                      actions: "allow",
                      environments: {},
                    },
                  },
                },
              },
            },
          },
          {
            secrets: ["SECRET_A"],
            requesters: ["account-x/repo-x"],
            to: {
              github: {
                account: { types: {} },
                accounts: {
                  "*": {
                    types: {
                      actions: {
                        allRepos: "deny",
                        privateRepos: "deny",
                        selectedRepos: "deny",
                        noRepos: "deny",
                      },
                    },
                  },
                },
                repo: { visibility: "private", types: { environments: {} } },
                repos: {
                  "*/*": {
                    visibility: "private",
                    types: {
                      actions: "deny",
                      environments: {},
                    },
                  },
                },
              },
            },
          },
        ],
      },
    },
  );

  const resultA = authorizer.authorizeSecret(
    createTestProvisionRequest({
      requester: { account: "account-x", repo: "repo-x" },
      secretDec: createTestSecretDec({ token: "account-y/repo-y.token-y" }),
    }),
  );
  const resultB = authorizer.authorizeSecret(
    createTestProvisionRequest({
      requester: { account: "account-x", repo: "repo-x" },
      secretDec: createTestSecretDec({ token: "account-y/repo-y.token-y" }),
      to: [
        createTestRepoProvisionRequestTarget(
          "actions",
          "account-a",
          "repo-a",
          "private",
        ),
      ],
    }),
  );

  const toText = createTextProvisionAuthExplainer();
  const toMdast = createMarkdownProvisionAuthExplainer();

  expect(toText(resultA)).toMatchInlineSnapshot(`
    "❌ Repo account-x/repo-x wasn't allowed to provision secret SECRET_A:
      ✅ Can use token declaration account-y/repo-y.token-y
      ❌ Can't provision token to GitHub Actions secret in account account-a:
        ✅ Account account-a was allowed access to token #1
        ❌ Can't provision to private repos based on 2 rules:
          ✅ Allowed by rule #1
          ❌ Denied by rule #2"
  `);
  await expect(toMarkdown(toMdast(resultA))).toMatchFileSnapshot(
    join(fixturesPath, "denied-after-allowed/a.md"),
  );
  expect(toText(resultB)).toMatchInlineSnapshot(`
    "❌ Repo account-x/repo-x wasn't allowed to provision secret SECRET_A:
      ✅ Can use token declaration account-y/repo-y.token-y
      ❌ Can't provision token to GitHub Actions secret in private repo account-a/repo-a:
        ✅ Repo account-a/repo-a was allowed access to token #2
        ❌ Can't provision secret based on 2 rules:
          ✅ Allowed by rule #1
          ❌ Denied by rule #2"
  `);
  await expect(toMarkdown(toMdast(resultB))).toMatchFileSnapshot(
    join(fixturesPath, "denied-after-allowed/b.md"),
  );
});

it("doesn't allow secrets when no rule matches the secret name", async () => {
  const createTokenRequest = createTestTokenRequestFactory();
  const tokenAuthorizer = createTestTokenAuthorizer({ metadata: "read" });
  const authorizer = createProvisionAuthorizer(
    createTokenRequest,
    tokenAuthorizer,
    {
      rules: {
        secrets: [
          {
            secrets: ["SECRET_A"],
            requesters: ["account-x/repo-x"],
            to: {
              github: {
                account: { types: {} },
                accounts: {
                  "*": {
                    types: {
                      actions: {
                        allRepos: "allow",
                        privateRepos: "allow",
                        selectedRepos: "allow",
                        noRepos: "allow",
                      },
                    },
                  },
                },
                repo: { visibility: "private", types: { environments: {} } },
                repos: {
                  "*/*": {
                    visibility: "private",
                    types: {
                      actions: "allow",
                      environments: {},
                    },
                  },
                },
              },
            },
          },
        ],
      },
    },
  );

  const resultA = authorizer.authorizeSecret(
    createTestProvisionRequest({
      requester: { account: "account-x", repo: "repo-x" },
      secretDec: createTestSecretDec({ token: "account-y/repo-y.token-y" }),
      name: "SECRET_X",
    }),
  );

  const toText = createTextProvisionAuthExplainer();
  const toMdast = createMarkdownProvisionAuthExplainer();

  expect(toText(resultA)).toMatchInlineSnapshot(`
    "❌ Repo account-x/repo-x wasn't allowed to provision secret SECRET_X:
      ✅ Can use token declaration account-y/repo-y.token-y
      ❌ Can't provision token to GitHub Actions secret in account account-a:
        ✅ Account account-a was allowed access to token #1
        ❌ Can't provision to private repos (no matching rules)"
  `);
  await expect(toMarkdown(toMdast(resultA))).toMatchFileSnapshot(
    join(fixturesPath, "denied-no-matching-secret/a.md"),
  );
});

it("doesn't allow secrets when two account patterns match but one allows and one denies", async () => {
  const createTokenRequest = createTestTokenRequestFactory();
  const tokenAuthorizer = createTestTokenAuthorizer({ metadata: "read" });
  const authorizer = createProvisionAuthorizer(
    createTokenRequest,
    tokenAuthorizer,
    {
      rules: {
        secrets: [
          {
            secrets: ["SECRET_A"],
            requesters: ["account-x/repo-x"],
            to: {
              github: {
                account: { types: {} },
                accounts: {
                  "*": {
                    types: {
                      actions: {
                        allRepos: "deny",
                        privateRepos: "deny",
                        selectedRepos: "deny",
                        noRepos: "deny",
                      },
                    },
                  },
                  "account-a": {
                    types: {
                      actions: {
                        allRepos: "allow",
                        privateRepos: "allow",
                        selectedRepos: "allow",
                        noRepos: "allow",
                      },
                    },
                  },
                },
                repo: { visibility: "private", types: { environments: {} } },
                repos: {},
              },
            },
          },
        ],
      },
    },
  );

  const resultA = authorizer.authorizeSecret(
    createTestProvisionRequest({
      requester: { account: "account-x", repo: "repo-x" },
      secretDec: createTestSecretDec({ token: "account-y/repo-y.token-y" }),
    }),
  );

  const toText = createTextProvisionAuthExplainer();
  const toMdast = createMarkdownProvisionAuthExplainer();

  expect(toText(resultA)).toMatchInlineSnapshot(`
    "❌ Repo account-x/repo-x wasn't allowed to provision secret SECRET_A:
      ✅ Can use token declaration account-y/repo-y.token-y
      ❌ Can't provision token to GitHub Actions secret in account account-a:
        ✅ Account account-a was allowed access to token #1
        ❌ Can't provision to private repos based on 1 rule:
          ❌ Denied by rule #1"
  `);
  await expect(toMarkdown(toMdast(resultA))).toMatchFileSnapshot(
    join(fixturesPath, "denied-account-allows-and-denies/a.md"),
  );
});

it("doesn't allow secrets when two repo patterns match but one allows and one denies", async () => {
  const createTokenRequest = createTestTokenRequestFactory();
  const tokenAuthorizer = createTestTokenAuthorizer({ metadata: "read" });
  const authorizer = createProvisionAuthorizer(
    createTokenRequest,
    tokenAuthorizer,
    {
      rules: {
        secrets: [
          {
            secrets: ["SECRET_A"],
            requesters: ["account-x/repo-x"],
            to: {
              github: {
                account: { types: {} },
                accounts: {},
                repo: { visibility: "private", types: { environments: {} } },
                repos: {
                  "*/*": {
                    visibility: "private",
                    types: {
                      actions: "deny",
                      environments: {},
                    },
                  },
                  "account-a/repo-a": {
                    visibility: "private",
                    types: {
                      actions: "allow",
                      environments: {},
                    },
                  },
                },
              },
            },
          },
        ],
      },
    },
  );

  const resultA = authorizer.authorizeSecret(
    createTestProvisionRequest({
      requester: { account: "account-x", repo: "repo-x" },
      secretDec: createTestSecretDec({ token: "account-y/repo-y.token-y" }),
      to: [
        createTestRepoProvisionRequestTarget(
          "actions",
          "account-a",
          "repo-a",
          "private",
        ),
      ],
    }),
  );

  const toText = createTextProvisionAuthExplainer();
  const toMdast = createMarkdownProvisionAuthExplainer();

  expect(toText(resultA)).toMatchInlineSnapshot(`
    "❌ Repo account-x/repo-x wasn't allowed to provision secret SECRET_A:
      ✅ Can use token declaration account-y/repo-y.token-y
      ❌ Can't provision token to GitHub Actions secret in private repo account-a/repo-a:
        ✅ Repo account-a/repo-a was allowed access to token #1
        ❌ Can't provision secret based on 1 rule:
          ❌ Denied by rule #1"
  `);
  await expect(toMarkdown(toMdast(resultA))).toMatchFileSnapshot(
    join(fixturesPath, "denied-repo-allows-and-denies/a.md"),
  );
});

it("doesn't allow secrets when some targets aren't allowed", async () => {
  const createTokenRequest = createTestTokenRequestFactory();
  const tokenAuthorizer = createTestTokenAuthorizer({ metadata: "read" });
  const authorizer = createProvisionAuthorizer(
    createTokenRequest,
    tokenAuthorizer,
    {
      rules: {
        secrets: [
          {
            secrets: ["SECRET_A"],
            requesters: ["account-x/repo-x"],
            to: {
              github: {
                account: { types: {} },
                accounts: {
                  "account-a": {
                    types: {
                      actions: {
                        allRepos: "allow",
                        privateRepos: "allow",
                        selectedRepos: "allow",
                        noRepos: "allow",
                      },
                      codespaces: {
                        allRepos: "deny",
                        privateRepos: "deny",
                        selectedRepos: "deny",
                        noRepos: "deny",
                      },
                      dependabot: {
                        allRepos: "allow",
                        privateRepos: "allow",
                        selectedRepos: "allow",
                        noRepos: "allow",
                      },
                      agents: {
                        allRepos: "allow",
                        privateRepos: "allow",
                        selectedRepos: "allow",
                        noRepos: "allow",
                      },
                    },
                  },
                },
                repo: { visibility: "private", types: { environments: {} } },
                repos: {},
              },
            },
          },
        ],
      },
    },
  );

  const resultA = authorizer.authorizeSecret(
    createTestProvisionRequest({
      requester: { account: "account-x", repo: "repo-x" },
      secretDec: createTestSecretDec({ token: "account-y/repo-y.token-y" }),
      to: [
        createTestAccountProvisionRequestTarget(
          "actions",
          "account-a",
          "private",
        ),
        createTestAccountProvisionRequestTarget(
          "agents",
          "account-a",
          "private",
        ),
        createTestAccountProvisionRequestTarget(
          "codespaces",
          "account-a",
          "private",
        ),
        createTestAccountProvisionRequestTarget(
          "dependabot",
          "account-a",
          "private",
        ),
      ],
    }),
  );

  const toText = createTextProvisionAuthExplainer();
  const toMdast = createMarkdownProvisionAuthExplainer();

  expect(toText(resultA)).toMatchInlineSnapshot(`
    "❌ Repo account-x/repo-x wasn't allowed to provision secret SECRET_A:
      ✅ Can use token declaration account-y/repo-y.token-y
      ✅ Can provision token to GitHub Actions secret in account account-a:
        ✅ Account account-a was allowed access to token #1
        ✅ Can provision to private repos based on 1 rule:
          ✅ Allowed by rule #1
      ✅ Can provision token to GitHub Agents secret in account account-a:
        ✅ Account account-a was allowed access to token #1
        ✅ Can provision to private repos based on 1 rule:
          ✅ Allowed by rule #1
      ❌ Can't provision token to GitHub Codespaces secret in account account-a:
        ✅ Account account-a was allowed access to token #1
        ❌ Can't provision to private repos based on 1 rule:
          ❌ Denied by rule #1
      ✅ Can provision token to Dependabot secret in account account-a:
        ✅ Account account-a was allowed access to token #1
        ✅ Can provision to private repos based on 1 rule:
          ✅ Allowed by rule #1"
  `);
  await expect(toMarkdown(toMdast(resultA))).toMatchFileSnapshot(
    join(fixturesPath, "denied-some-targets/a.md"),
  );
});

it("doesn't allow secrets when no targets are specified", async () => {
  const createTokenRequest = createTestTokenRequestFactory();
  const tokenAuthorizer = createTestTokenAuthorizer({ metadata: "read" });
  const authorizer = createProvisionAuthorizer(
    createTokenRequest,
    tokenAuthorizer,
    {
      rules: {
        secrets: [
          {
            secrets: ["SECRET_A"],
            requesters: ["account-x/repo-x"],
            to: {
              github: {
                account: { types: {} },
                accounts: {},
                repo: { visibility: "private", types: { environments: {} } },
                repos: {},
              },
            },
          },
        ],
      },
    },
  );

  const resultA = authorizer.authorizeSecret(
    createTestProvisionRequest({
      requester: { account: "account-x", repo: "repo-x" },
      secretDec: createTestSecretDec({ token: "account-y/repo-y.token-y" }),
      to: [],
    }),
  );

  const toText = createTextProvisionAuthExplainer();
  const toMdast = createMarkdownProvisionAuthExplainer();

  expect(toText(resultA)).toMatchInlineSnapshot(`
    "❌ Repo account-x/repo-x wasn't allowed to provision secret SECRET_A:
      ✅ Can use token declaration account-y/repo-y.token-y
      ❌ No targets specified"
  `);
  await expect(toMarkdown(toMdast(resultA))).toMatchFileSnapshot(
    join(fixturesPath, "missing-targets/a.md"),
  );
});

it("doesn't allow secrets when the token isn't allowed for a target", async () => {
  const createTokenRequest = createTestTokenRequestFactory();
  const tokenAuthorizer = createTestTokenAuthorizer({});
  const authorizer = createProvisionAuthorizer(
    createTokenRequest,
    tokenAuthorizer,
    {
      rules: {
        secrets: [
          {
            secrets: ["*"],
            requesters: ["*/*"],
            to: {
              github: {
                account: { types: {} },
                accounts: {
                  "*": {
                    types: {
                      actions: {
                        allRepos: "allow",
                        privateRepos: "allow",
                        selectedRepos: "allow",
                        noRepos: "allow",
                      },
                    },
                  },
                },
                repo: { visibility: "private", types: { environments: {} } },
                repos: {
                  "*/*": {
                    visibility: "private",
                    types: { actions: "allow", environments: {} },
                  },
                },
              },
            },
          },
        ],
      },
    },
  );

  const resultA = authorizer.authorizeSecret(
    createTestProvisionRequest({
      requester: { account: "account-x", repo: "repo-x" },
      tokenDec: createTestTokenDec({ permissions: { contents: "write" } }),
      secretDec: createTestSecretDec({ token: "account-y/repo-y.token-y" }),
      to: [
        createTestAccountProvisionRequestTarget(
          "actions",
          "account-a",
          "private",
        ),
        createTestRepoProvisionRequestTarget(
          "actions",
          "account-a",
          "repo-a",
          "private",
        ),
      ],
    }),
  );

  const toText = createTextProvisionAuthExplainer();
  const toMdast = createMarkdownProvisionAuthExplainer();

  expect(toText(resultA)).toMatchInlineSnapshot(`
    "❌ Repo account-x/repo-x wasn't allowed to provision secret SECRET_A:
      ✅ Can use token declaration account-y/repo-y.token-y
      ❌ Can't provision token to GitHub Actions secret in account account-a:
        ❌ Account account-a was denied access to token #1
        ✅ Can provision to private repos based on 1 rule:
          ✅ Allowed by rule #1
      ❌ Can't provision token to GitHub Actions secret in private repo account-a/repo-a:
        ❌ Repo account-a/repo-a was denied access to token #2
        ✅ Can provision secret based on 1 rule:
          ✅ Allowed by rule #1"
  `);
  await expect(toMarkdown(toMdast(resultA))).toMatchFileSnapshot(
    join(fixturesPath, "denied-token-not-allowed/a.md"),
  );
});

it("doesn't allow secrets for unshared token declarations", async () => {
  const createTokenRequest = createTestTokenRequestFactory();
  const tokenAuthorizer = createTestTokenAuthorizer({ metadata: "read" });
  const authorizer = createProvisionAuthorizer(
    createTokenRequest,
    tokenAuthorizer,
    {
      rules: {
        secrets: [
          {
            secrets: ["SECRET_A"],
            requesters: ["account-x/repo-x"],
            to: {
              github: {
                account: { types: {} },
                accounts: {
                  "account-a": {
                    types: {
                      actions: {
                        allRepos: "allow",
                        privateRepos: "allow",
                        selectedRepos: "allow",
                        noRepos: "allow",
                      },
                    },
                  },
                },
                repo: { visibility: "private", types: { environments: {} } },
                repos: {},
              },
            },
          },
        ],
      },
    },
  );

  const resultA = authorizer.authorizeSecret(
    createTestProvisionRequest({
      requester: { account: "account-x", repo: "repo-x" },
      tokenDec: undefined,
      tokenDecIsRegistered: true,
      secretDec: createTestSecretDec({ token: "account-y/repo-y.token-y" }),
    }),
  );

  const toText = createTextProvisionAuthExplainer();
  const toMdast = createMarkdownProvisionAuthExplainer();

  expect(toText(resultA)).toMatchInlineSnapshot(`
    "❌ Repo account-x/repo-x wasn't allowed to provision secret SECRET_A:
      ❌ Can't use token declaration account-y/repo-y.token-y because it isn't shared
      ❌ Can't provision token to GitHub Actions secret in account account-a:
        ❌ Token can't be authorized without a declaration
        ✅ Can provision to private repos based on 1 rule:
          ✅ Allowed by rule #1"
  `);
  await expect(toMarkdown(toMdast(resultA))).toMatchFileSnapshot(
    join(fixturesPath, "unshared-token-declaration/a.md"),
  );
});

it("doesn't allow secrets for undefined token declarations", async () => {
  const createTokenRequest = createTestTokenRequestFactory();
  const tokenAuthorizer = createTestTokenAuthorizer({ metadata: "read" });
  const authorizer = createProvisionAuthorizer(
    createTokenRequest,
    tokenAuthorizer,
    {
      rules: {
        secrets: [
          {
            secrets: ["SECRET_A"],
            requesters: ["account-x/repo-x"],
            to: {
              github: {
                account: { types: {} },
                accounts: {
                  "account-a": {
                    types: {
                      actions: {
                        allRepos: "allow",
                        privateRepos: "allow",
                        selectedRepos: "allow",
                        noRepos: "allow",
                      },
                    },
                  },
                },
                repo: { visibility: "private", types: { environments: {} } },
                repos: {},
              },
            },
          },
        ],
      },
    },
  );

  const resultA = authorizer.authorizeSecret(
    createTestProvisionRequest({
      requester: { account: "account-x", repo: "repo-x" },
      tokenDec: undefined,
      tokenDecIsRegistered: false,
      secretDec: createTestSecretDec({ token: "account-y/repo-y.token-y" }),
    }),
  );

  const toText = createTextProvisionAuthExplainer();
  const toMdast = createMarkdownProvisionAuthExplainer();

  expect(toText(resultA)).toMatchInlineSnapshot(`
    "❌ Repo account-x/repo-x wasn't allowed to provision secret SECRET_A:
      ❌ Can't use token declaration account-y/repo-y.token-y because it doesn't exist
      ❌ Can't provision token to GitHub Actions secret in account account-a:
        ❌ Token can't be authorized without a declaration
        ✅ Can provision to private repos based on 1 rule:
          ✅ Allowed by rule #1"
  `);
  await expect(toMarkdown(toMdast(resultA))).toMatchFileSnapshot(
    join(fixturesPath, "undefined-token-declaration/a.md"),
  );
});

it("doesn't allow secrets when the account matches but the secret type isn't allowed", async () => {
  const createTokenRequest = createTestTokenRequestFactory();
  const tokenAuthorizer = createTestTokenAuthorizer({ metadata: "read" });
  const authorizer = createProvisionAuthorizer(
    createTokenRequest,
    tokenAuthorizer,
    {
      rules: {
        secrets: [
          {
            secrets: ["SECRET_A"],
            requesters: ["account-x/repo-x"],
            to: {
              github: {
                account: { types: {} },
                accounts: {
                  "account-a": {
                    types: {
                      codespaces: {
                        allRepos: "allow",
                        privateRepos: "allow",
                        selectedRepos: "allow",
                        noRepos: "allow",
                      },
                    },
                  },
                },
                repo: { visibility: "private", types: { environments: {} } },
                repos: {},
              },
            },
          },
        ],
      },
    },
  );

  const resultA = authorizer.authorizeSecret(
    createTestProvisionRequest({
      requester: { account: "account-x", repo: "repo-x" },
      secretDec: createTestSecretDec({ token: "account-y/repo-y.token-y" }),
    }),
  );

  const toText = createTextProvisionAuthExplainer();
  const toMdast = createMarkdownProvisionAuthExplainer();

  expect(toText(resultA)).toMatchInlineSnapshot(`
    "❌ Repo account-x/repo-x wasn't allowed to provision secret SECRET_A:
      ✅ Can use token declaration account-y/repo-y.token-y
      ❌ Can't provision token to GitHub Actions secret in account account-a:
        ✅ Account account-a was allowed access to token #1
        ❌ Can't provision to private repos (no matching rules)"
  `);
  await expect(toMarkdown(toMdast(resultA))).toMatchFileSnapshot(
    join(fixturesPath, "denied-secret-type-not-allowed/a.md"),
  );
});

it("renders unresolved patterns in the explainers", async () => {
  const createTokenRequest = createTestTokenRequestFactory();
  const tokenAuthorizer = createTestTokenAuthorizer({ metadata: "read" });
  const authorizer = createProvisionAuthorizer(
    createTokenRequest,
    tokenAuthorizer,
    {
      rules: {
        secrets: [
          {
            secrets: ["SECRET_A"],
            requesters: ["account-x/repo-x"],
            to: {
              github: {
                account: { types: {} },
                accounts: {
                  "account-a": {
                    types: {
                      actions: {
                        allRepos: "allow",
                        privateRepos: "allow",
                        selectedRepos: "allow",
                        noRepos: "allow",
                      },
                    },
                  },
                },
                repo: { visibility: "private", types: { environments: {} } },
                repos: {},
              },
            },
          },
        ],
      },
    },
  );

  const result = authorizer.authorizeSecret(
    createTestProvisionRequest({
      requester: { account: "account-x", repo: "repo-x" },
      secretDec: createTestSecretDec({ token: "account-y/repo-y.token-y" }),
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
          scope: "selectedRepo",
          account: "account-a",
          pattern: createNamePattern("solo"),
          secretTypes: ["actions"],
          isConfigIssue: true,
        },
        {
          scope: "selectedRepo",
          account: "account-a",
          pattern: createNamePattern("many"),
          secretTypes: ["actions", "codespaces", "dependabot"],
          isConfigIssue: true,
        },
        {
          scope: "environment",
          repo: { account: "account-a", repo: "repo-b" },
          pattern: createNamePattern("staging-*"),
          isConfigIssue: false,
        },
        {
          scope: "tokenRepo",
          token: "account-y/repo-y.token-y",
          account: "account-y",
          pattern: createNamePattern("api"),
          isConfigIssue: true,
        },
      ],
    }),
  );

  const toText = createTextProvisionAuthExplainer();
  const toMdast = createMarkdownProvisionAuthExplainer();

  expect(toText(result)).toMatchInlineSnapshot(`
    "✅ Repo account-x/repo-x was allowed to provision secret SECRET_A:
      ✅ Can use token declaration account-y/repo-y.token-y
      ✅ Can provision token to GitHub Actions secret in account account-a:
        ✅ Account account-a was allowed access to token #1
        ✅ Can provision to private repos based on 1 rule:
          ✅ Allowed by rule #1
      ❌ Unresolved repo pattern account-a/missing didn't resolve to any repository reachable by a provisioner
      ➖ Unresolved account pattern missing-* didn't resolve to any account reachable by a provisioner
      ➖ Unresolved selected-repo pattern team-* for account account-a (GitHub Actions and GitHub Codespaces) didn't resolve to any repository reachable by a provisioner
      ❌ Unresolved selected-repo pattern solo for account account-a (GitHub Actions) didn't resolve to any repository reachable by a provisioner
      ❌ Unresolved selected-repo pattern many for account account-a (GitHub Actions, GitHub Codespaces and Dependabot) didn't resolve to any repository reachable by a provisioner
      ➖ Unresolved environment pattern staging-* didn't resolve to any environment in account-a/repo-b
      ❌ Unresolved token declaration account-y/repo-y.token-y repo pattern api didn't resolve to any repository reachable by an issuer"
  `);
  await expect(toMarkdown(toMdast(result))).toMatchFileSnapshot(
    join(fixturesPath, "unresolved-patterns/a.md"),
  );
});
