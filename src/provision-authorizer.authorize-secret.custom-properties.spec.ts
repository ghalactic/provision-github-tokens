import { expect, it } from "vitest";
import {
  createTestAccountProvisionRequestTarget,
  createTestEnvironmentProvisionRequestTarget,
  createTestProvisionRequest,
  createTestRepoProvisionRequestTarget,
} from "../test/provision-request.js";
import { createTestTokenAuthorizer } from "../test/token-authorizer.js";
import { createTestTokenRequestFactory } from "../test/token-request.js";
import { createProvisionAuthorizer } from "./provision-authorizer.js";
import type { ProvisionAuthRepoTargetResult } from "./type/provision-auth-result.js";

it.each([
  ["cost-center", "payments", true],
  ["Cost-Center", "PAYMENTS", true],
  ["cost-center", "audit", false],
  ["data-classification", "restricted", false],
] as const)(
  "gates a pattern repo target matching %s = %s",
  (name, value, expected) => {
    const authorizer = createProvisionAuthorizer(
      createTestTokenRequestFactory(),
      createTestTokenAuthorizer({ metadata: "read" }),
      {
        rules: {
          secrets: [
            {
              secrets: ["SECRET_A"],
              requesters: ["account-a/repo-a"],
              to: {
                github: {
                  account: { types: {} },
                  accounts: {},
                  repo: { visibility: "private", types: { environments: {} } },
                  repos: {
                    "account-a/repo-target": {
                      visibility: "private",
                      customProperties: { [name]: value },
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

    const result = authorizer.authorizeSecret(
      createTestProvisionRequest({
        to: [
          createTestRepoProvisionRequestTarget(
            "actions",
            "account-a",
            "repo-target",
            "private",
            { "cost-center": ["payments"] },
          ),
        ],
      }),
    );

    expect(result.isAllowed).toBe(expected);
  },
);

it.each([
  ["payments", true],
  ["audit", false],
] as const)(
  "gates a self repo target matching cost-center = %s",
  (value, expected) => {
    const authorizer = createProvisionAuthorizer(
      createTestTokenRequestFactory(),
      createTestTokenAuthorizer({ metadata: "read" }),
      {
        rules: {
          secrets: [
            {
              secrets: ["SECRET_A"],
              requesters: ["account-a/repo-a"],
              to: {
                github: {
                  account: { types: {} },
                  accounts: {},
                  repo: {
                    visibility: "private",
                    customProperties: { "cost-center": value },
                    types: { actions: "allow", environments: {} },
                  },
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
        to: [
          createTestRepoProvisionRequestTarget(
            "actions",
            "account-a",
            "repo-a",
            "private",
            { "cost-center": ["payments"] },
          ),
        ],
      }),
    );

    expect(result.isAllowed).toBe(expected);
  },
);

it.each([
  ["payments", true],
  ["audit", false],
] as const)(
  "gates an environment target matching cost-center = %s",
  (value, expected) => {
    const authorizer = createProvisionAuthorizer(
      createTestTokenRequestFactory(),
      createTestTokenAuthorizer({ metadata: "read" }),
      {
        rules: {
          secrets: [
            {
              secrets: ["SECRET_A"],
              requesters: ["account-a/repo-a"],
              to: {
                github: {
                  account: { types: {} },
                  accounts: {},
                  repo: { visibility: "private", types: { environments: {} } },
                  repos: {
                    "account-a/repo-target": {
                      visibility: "private",
                      customProperties: { "cost-center": value },
                      types: {
                        environments: {
                          "env-a": "allow",
                        },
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

    const result = authorizer.authorizeSecret(
      createTestProvisionRequest({
        to: [
          createTestEnvironmentProvisionRequestTarget(
            "account-a",
            "repo-target",
            "env-a",
            "private",
            { "cost-center": ["payments"] },
          ),
        ],
      }),
    );

    expect(result.isAllowed).toBe(expected);
  },
);

it("gates the repos of a selected account secret by custom properties", () => {
  const authorizer = createProvisionAuthorizer(
    createTestTokenRequestFactory(),
    createTestTokenAuthorizer({ metadata: "read" }),
    {
      rules: {
        secrets: [
          {
            secrets: ["SECRET_A"],
            requesters: ["account-a/repo-a"],
            to: {
              github: {
                account: { types: { actions: { selectedRepos: "allow" } } },
                accounts: {},
                repo: { visibility: "private", types: { environments: {} } },
                repos: {
                  "account-a/repo-*": {
                    visibility: "private",
                    customProperties: { "cost-center": "payments" },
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

  const result = authorizer.authorizeSecret(
    createTestProvisionRequest({
      to: [
        createTestAccountProvisionRequestTarget("actions", "account-a", {
          patterns: ["repo-*"],
          repos: [
            {
              ref: { account: "account-a", repo: "repo-x" },
              id: 1,
              visibility: "private",
              customProperties: { "cost-center": ["payments"] },
            },
            {
              ref: { account: "account-a", repo: "repo-y" },
              id: 2,
              visibility: "private",
              customProperties: { "cost-center": ["audit"] },
            },
          ],
        }),
      ],
    }),
  );

  expect(result.isAllowed).toBe(false);

  const target = result.results[0];

  if (!("selectedRepos" in target) || target.selectedRepos == null) {
    throw new Error("Invariant violation: Missing selected repos");
  }

  expect(target.selectedRepos.results["account-a/repo-x"].isAllowed).toBe(true);
  expect(
    target.selectedRepos.results["account-a/repo-x"].customProperties,
  ).toEqual({ "cost-center": ["payments"] });
  expect(target.selectedRepos.results["account-a/repo-y"].isAllowed).toBe(
    false,
  );
});

it("applies deny-wins across rules that match custom properties", () => {
  const authorizer = createProvisionAuthorizer(
    createTestTokenRequestFactory(),
    createTestTokenAuthorizer({ metadata: "read" }),
    {
      rules: {
        secrets: [
          {
            secrets: ["SECRET_A"],
            requesters: ["account-a/repo-a"],
            to: {
              github: {
                account: { types: {} },
                accounts: {},
                repo: { visibility: "private", types: { environments: {} } },
                repos: {
                  "account-a/repo-target": {
                    visibility: "private",
                    customProperties: { "cost-center": "payments" },
                    types: { actions: "allow", environments: {} },
                  },
                },
              },
            },
          },
          {
            secrets: ["SECRET_A"],
            requesters: ["account-a/repo-a"],
            to: {
              github: {
                account: { types: {} },
                accounts: {},
                repo: { visibility: "private", types: { environments: {} } },
                repos: {
                  "account-a/repo-target": {
                    visibility: "private",
                    customProperties: { "cost-center": "payments" },
                    types: { actions: "deny", environments: {} },
                  },
                },
              },
            },
          },
        ],
      },
    },
  );

  const result = authorizer.authorizeSecret(
    createTestProvisionRequest({
      to: [
        createTestRepoProvisionRequestTarget(
          "actions",
          "account-a",
          "repo-target",
          "private",
          { "cost-center": ["payments"] },
        ),
      ],
    }),
  );

  expect(result.isAllowed).toBe(false);
});

it("carries the repo's custom properties on a repo target result", () => {
  const authorizer = createProvisionAuthorizer(
    createTestTokenRequestFactory(),
    createTestTokenAuthorizer({ metadata: "read" }),
    {
      rules: {
        secrets: [
          {
            secrets: ["SECRET_A"],
            requesters: ["account-a/repo-a"],
            to: {
              github: {
                account: { types: {} },
                accounts: {},
                repo: { visibility: "private", types: { environments: {} } },
                repos: {
                  "account-a/repo-target": {
                    visibility: "private",
                    customProperties: { "cost-center": "payments" },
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

  const result = authorizer.authorizeSecret(
    createTestProvisionRequest({
      to: [
        createTestRepoProvisionRequestTarget(
          "actions",
          "account-a",
          "repo-target",
          "private",
          { "Cost-Center": ["payments"], "service-tier": ["gold", "silver"] },
        ),
      ],
    }),
  );

  const target = result.results[0] as ProvisionAuthRepoTargetResult;

  expect(target.target.customProperties).toEqual({
    "Cost-Center": ["payments"],
    "service-tier": ["gold", "silver"],
  });
});

it.each([
  ["private", "private", true],
  ["private", "public", false],
  ["public", "internal", true],
] as const)(
  "combines custom properties with a %s visibility rule against a %s repo",
  (ruleVisibility, repoVisibility, expected) => {
    const authorizer = createProvisionAuthorizer(
      createTestTokenRequestFactory(),
      createTestTokenAuthorizer({ metadata: "read" }),
      {
        rules: {
          secrets: [
            {
              secrets: ["SECRET_A"],
              requesters: ["account-a/repo-a"],
              to: {
                github: {
                  account: { types: {} },
                  accounts: {},
                  repo: { visibility: "private", types: { environments: {} } },
                  repos: {
                    "account-a/repo-target": {
                      visibility: ruleVisibility,
                      customProperties: { "cost-center": "payments" },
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

    const result = authorizer.authorizeSecret(
      createTestProvisionRequest({
        to: [
          createTestRepoProvisionRequestTarget(
            "actions",
            "account-a",
            "repo-target",
            repoVisibility,
            { "cost-center": ["payments"] },
          ),
        ],
      }),
    );

    expect(result.isAllowed).toBe(expected);
  },
);

it.each([
  ["payments", true],
  ["audit", false],
] as const)(
  "gates a self repo environment target matching cost-center = %s",
  (value, expected) => {
    const authorizer = createProvisionAuthorizer(
      createTestTokenRequestFactory(),
      createTestTokenAuthorizer({ metadata: "read" }),
      {
        rules: {
          secrets: [
            {
              secrets: ["SECRET_A"],
              requesters: ["account-a/repo-a"],
              to: {
                github: {
                  account: { types: {} },
                  accounts: {},
                  repo: {
                    visibility: "private",
                    customProperties: { "cost-center": value },
                    types: { environments: { "env-a": "allow" } },
                  },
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
        to: [
          createTestEnvironmentProvisionRequestTarget(
            "account-a",
            "repo-a",
            "env-a",
            "private",
            { "cost-center": ["payments"] },
          ),
        ],
      }),
    );

    expect(result.isAllowed).toBe(expected);
  },
);
