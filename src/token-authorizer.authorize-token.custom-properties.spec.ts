import { expect, it } from "vitest";
import { createTestTokenDec } from "../test/declaration.js";
import { createTestRepoRegistry } from "../test/repo-registry.js";
import { createTokenAuthorizer } from "./token-authorizer.js";
import type { CustomPropertyCriteria } from "./type/custom-properties.js";

it.each([
  [
    "matching name and value",
    { "cost-center": "payments" },
    { "cost-center": "payments" },
    true,
  ],
  [
    "case-insensitive name",
    { "Cost-Center": "payments" },
    { "cost-center": "payments" },
    true,
  ],
  [
    "case-insensitive value",
    { "cost-center": "PAYMENTS" },
    { "cost-center": "payments" },
    true,
  ],
  [
    "a listed value",
    { "service-tier": "silver" },
    { "service-tier": ["gold", "silver"] },
    true,
  ],
  [
    "no listed value",
    { "service-tier": "bronze" },
    { "service-tier": ["gold", "silver"] },
    false,
  ],
  [
    "a multi-select intersection",
    { "service-tier": ["legacy", "gold"] },
    { "service-tier": ["gold"] },
    true,
  ],
  [
    "no multi-select intersection",
    { "service-tier": ["legacy"] },
    { "service-tier": ["gold"] },
    false,
  ],
  [
    "every named property",
    { "cost-center": "payments" },
    { "cost-center": "payments", "data-classification": "restricted" },
    false,
  ],
  [
    "an exact value",
    { "cost-center": "payments" },
    { "cost-center": "pay*" },
    false,
  ],
  [
    "case-insensitive duplicate configured values",
    { "cost-center": "payments" },
    { "Cost-Center": ["payments", "PAYMENTS"] },
    true,
  ],
  [
    "an unset property",
    { "cost-center": null },
    { "cost-center": "payments" },
    false,
  ],
  ["no custom properties", undefined, { "cost-center": "payments" }, false],
  [
    "a boolean criterion",
    { "soc2-scoped": "true" },
    { "soc2-scoped": true },
    true,
  ],
] as const)(
  "matches %s",
  (_label, repoProperties, customProperties, expected) => {
    const authorizer = createTokenAuthorizer(
      createTestRepoRegistry([
        "account-a",
        "repo-a",
        "private",
        repoProperties,
      ]),
      {
        rules: [
          {
            resources: [
              {
                accounts: ["account-a"],
                noRepos: false,
                allRepos: false,
                selectedRepos: {
                  repos: ["*"],
                  visibility: "private",
                  customProperties: customProperties as CustomPropertyCriteria,
                },
              },
            ],
            consumers: ["account-x"],
            permissions: { contents: "write" },
          },
        ],
      },
    );

    const result = authorizer.authorizeToken({
      consumer: { account: "account-x" },
      tokenDec: createTestTokenDec({
        as: "role-a",
        repos: ["*"],
        permissions: { contents: "write" },
      }),
      repos: ["repo-a"],
    });

    expect(result.isAllowed).toBe(expected);
  },
);

it("denies a repo without a value for a named property", () => {
  const authorizer = createTokenAuthorizer(
    createTestRepoRegistry(["account-a", "repo-a", "private", {}]),
    {
      rules: [
        {
          resources: [
            {
              accounts: ["account-a"],
              noRepos: false,
              allRepos: false,
              selectedRepos: {
                repos: ["*"],
                visibility: "private",
                customProperties: { "cost-center": "payments" },
              },
            },
          ],
          consumers: ["account-x"],
          permissions: { contents: "write" },
        },
      ],
    },
  );

  const result = authorizer.authorizeToken({
    consumer: { account: "account-x" },
    tokenDec: createTestTokenDec({
      as: "role-a",
      repos: ["*"],
      permissions: { contents: "write" },
    }),
    repos: ["repo-a"],
  });

  expect(result.isAllowed).toBe(false);
});

it.each([
  ["private", "private", true],
  ["private", "public", false],
] as const)(
  "combines custom properties with a %s visibility rule against a %s repo",
  (ruleVisibility, repoVisibility, expected) => {
    const authorizer = createTokenAuthorizer(
      createTestRepoRegistry([
        "account-a",
        "repo-a",
        repoVisibility,
        { "cost-center": "payments" },
      ]),
      {
        rules: [
          {
            resources: [
              {
                accounts: ["account-a"],
                noRepos: false,
                allRepos: false,
                selectedRepos: {
                  repos: ["*"],
                  visibility: ruleVisibility,
                  customProperties: { "cost-center": "payments" },
                },
              },
            ],
            consumers: ["account-x"],
            permissions: { contents: "write" },
          },
        ],
      },
    );

    const result = authorizer.authorizeToken({
      consumer: { account: "account-x" },
      tokenDec: createTestTokenDec({
        as: "role-a",
        repos: ["*"],
        permissions: { contents: "write" },
      }),
      repos: ["repo-a"],
    });

    expect(result.isAllowed).toBe(expected);
  },
);

it("carries the repo's custom properties on the result", () => {
  const authorizer = createTokenAuthorizer(
    createTestRepoRegistry([
      "account-a",
      "repo-a",
      "private",
      { "Cost-Center": "payments", "service-tier": ["gold", "silver"] },
    ]),
    {
      rules: [
        {
          resources: [
            {
              accounts: ["account-a"],
              noRepos: false,
              allRepos: false,
              selectedRepos: {
                repos: ["*"],
                visibility: "private",
                customProperties: { "cost-center": "payments" },
              },
            },
          ],
          consumers: ["account-x"],
          permissions: { contents: "write" },
        },
      ],
    },
  );

  const result = authorizer.authorizeToken({
    consumer: { account: "account-x" },
    tokenDec: createTestTokenDec({
      as: "role-a",
      repos: ["*"],
      permissions: { contents: "write" },
    }),
    repos: ["repo-a"],
  });

  expect(result).toMatchObject({
    type: "SELECTED_REPOS",
    results: {
      "account-a/repo-a": {
        customProperties: {
          "Cost-Center": "payments",
          "service-tier": ["gold", "silver"],
        },
      },
    },
  });
});

it.each([
  ["repo-a", true],
  ["other", false],
] as const)(
  "combines custom properties with a repo-name pattern for %s",
  (repo, expected) => {
    const authorizer = createTokenAuthorizer(
      createTestRepoRegistry(
        ["account-a", "repo-a", "private", { "cost-center": "payments" }],
        ["account-a", "other", "private", { "cost-center": "payments" }],
      ),
      {
        rules: [
          {
            resources: [
              {
                accounts: ["account-a"],
                noRepos: false,
                allRepos: false,
                selectedRepos: {
                  repos: ["repo-*"],
                  visibility: "private",
                  customProperties: { "cost-center": "payments" },
                },
              },
            ],
            consumers: ["account-x"],
            permissions: { contents: "write" },
          },
        ],
      },
    );

    const result = authorizer.authorizeToken({
      consumer: { account: "account-x" },
      tokenDec: createTestTokenDec({
        as: "role-a",
        repos: ["*"],
        permissions: { contents: "write" },
      }),
      repos: [repo],
    });

    expect(result.isAllowed).toBe(expected);
  },
);

it("leaves an all-repos token request unaffected by custom property criteria", () => {
  const authorizer = createTokenAuthorizer(
    createTestRepoRegistry([
      "account-a",
      "repo-a",
      "private",
      { "cost-center": "audit" },
    ]),
    {
      rules: [
        {
          resources: [
            {
              accounts: ["account-a"],
              noRepos: false,
              allRepos: false,
              selectedRepos: {
                repos: ["*"],
                visibility: "private",
                customProperties: { "cost-center": "payments" },
              },
            },
          ],
          consumers: ["account-x"],
          permissions: { contents: "write" },
        },
        {
          resources: [
            {
              accounts: ["account-a"],
              noRepos: false,
              allRepos: true,
            },
          ],
          consumers: ["account-x"],
          permissions: { contents: "read" },
        },
      ],
    },
  );

  const result = authorizer.authorizeToken({
    consumer: { account: "account-x" },
    tokenDec: createTestTokenDec({
      as: "role-a",
      repos: "all",
      permissions: { contents: "read" },
    }),
    repos: "all",
  });

  expect(result.type).toBe("ALL_REPOS");
  expect(result.isAllowed).toBe(true);
});
