import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { beforeEach, expect, it, vi } from "vitest";
import { __reset as __resetCore } from "../../__mocks__/@actions/core.ts";
import { __reset as __resetOctokit } from "../../__mocks__/@octokit/action.ts";
import { throws } from "../../test/error.ts";
import { parseProviderConfig } from "./provider-config.ts";

vi.mock("@actions/core");
vi.mock("@octokit/action");

const fixturesPath = join(import.meta.dirname, "testdata/provider-config");

beforeEach(() => {
  __resetCore();
  __resetOctokit();
});

it("parses custom property criteria", async () => {
  const fixturePath = join(fixturesPath, "custom-properties.yml");
  const yaml = await readFile(fixturePath, "utf-8");

  const config = parseProviderConfig(
    { account: "account-self", repo: "repo-self" },
    "path/to/config.yml",
    yaml,
  );

  expect(
    config.permissions.rules[0].resources[0].selectedRepos?.customProperties,
  ).toEqual({
    "cost-center": "payments",
    "service-tier": ["gold", "silver"],
    "soc2-scoped": false,
  });
  expect(
    config.provision.rules.secrets[0].to.github.repos["account-a/*"]
      .customProperties,
  ).toEqual({
    "data-classification": ["restricted"],
    "service-tier": "gold",
    "soc2-scoped": false,
  });
  expect(
    config.provision.rules.secrets[0].to.github.repo.customProperties,
  ).toEqual({
    "cost-center": "payments",
    "soc2-scoped": true,
  });
});

it("leaves custom property criteria undefined when omitted", async () => {
  const fixturePath = join(fixturesPath, "custom-properties-omitted.yml");
  const yaml = await readFile(fixturePath, "utf-8");

  const config = parseProviderConfig(
    { account: "account-self", repo: "repo-self" },
    "path/to/config.yml",
    yaml,
  );

  expect(
    config.permissions.rules[0].resources[0].selectedRepos?.customProperties,
  ).toBeUndefined();
  expect(
    config.provision.rules.secrets[0].to.github.repo.customProperties,
  ).toBeUndefined();
});

it("throws when custom properties are empty", async () => {
  const fixturePath = join(fixturesPath, "invalid-custom-properties-empty.yml");
  const yaml = await readFile(fixturePath, "utf-8");

  expect(
    throws(() =>
      parseProviderConfig(
        { account: "account-self", repo: "repo-self" },
        "path/to/config.yml",
        yaml,
      ),
    ),
  ).toMatchInlineSnapshot(`
    "Parsing of provider configuration failed

    Caused by: Invalid provider configuration:
      - must NOT have fewer than 1 properties (/permissions/rules/0/resources/0/selectedRepos/customProperties)"
  `);
});

it("throws when a custom property name is invalid", async () => {
  const fixturePath = join(fixturesPath, "invalid-custom-properties-name.yml");
  const yaml = await readFile(fixturePath, "utf-8");

  expect(
    throws(() =>
      parseProviderConfig(
        { account: "account-self", repo: "repo-self" },
        "path/to/config.yml",
        yaml,
      ),
    ),
  ).toMatchInlineSnapshot(`
    "Parsing of provider configuration failed

    Caused by: Invalid provider configuration:
      - must only contain alphanumeric characters, underscores, dollar signs, hash signs, or hyphens, and can't be longer than 75 characters (/permissions/rules/0/resources/0/selectedRepos/customProperties)
      - property name must be valid (/permissions/rules/0/resources/0/selectedRepos/customProperties)"
  `);
});

it("throws when a custom property value is invalid", async () => {
  const fixturePath = join(fixturesPath, "invalid-custom-properties-value.yml");
  const yaml = await readFile(fixturePath, "utf-8");

  expect(
    throws(() =>
      parseProviderConfig(
        { account: "account-self", repo: "repo-self" },
        "path/to/config.yml",
        yaml,
      ),
    ),
  ).toMatchInlineSnapshot(`
    "Parsing of provider configuration failed

    Caused by: Invalid provider configuration:
      - must be string (/permissions/rules/0/resources/0/selectedRepos/customProperties/cost-center)
      - must be boolean (/permissions/rules/0/resources/0/selectedRepos/customProperties/cost-center)
      - must be array (/permissions/rules/0/resources/0/selectedRepos/customProperties/cost-center)
      - must match exactly one schema in oneOf (/permissions/rules/0/resources/0/selectedRepos/customProperties/cost-center)"
  `);
});

it("throws when a custom property value list is empty", async () => {
  const fixturePath = join(
    fixturesPath,
    "invalid-custom-properties-empty-array.yml",
  );
  const yaml = await readFile(fixturePath, "utf-8");

  expect(
    throws(() =>
      parseProviderConfig(
        { account: "account-self", repo: "repo-self" },
        "path/to/config.yml",
        yaml,
      ),
    ),
  ).toMatchInlineSnapshot(`
    "Parsing of provider configuration failed

    Caused by: Invalid provider configuration:
      - must be string (/permissions/rules/0/resources/0/selectedRepos/customProperties/cost-center)
      - must be boolean (/permissions/rules/0/resources/0/selectedRepos/customProperties/cost-center)
      - must NOT have fewer than 1 items (/permissions/rules/0/resources/0/selectedRepos/customProperties/cost-center)
      - must match exactly one schema in oneOf (/permissions/rules/0/resources/0/selectedRepos/customProperties/cost-center)"
  `);
});

it("throws when a custom property value list has duplicates", async () => {
  const fixturePath = join(
    fixturesPath,
    "invalid-custom-properties-duplicate.yml",
  );
  const yaml = await readFile(fixturePath, "utf-8");

  expect(
    throws(() =>
      parseProviderConfig(
        { account: "account-self", repo: "repo-self" },
        "path/to/config.yml",
        yaml,
      ),
    ),
  ).toMatchInlineSnapshot(`
    "Parsing of provider configuration failed

    Caused by: Invalid provider configuration:
      - must be string (/permissions/rules/0/resources/0/selectedRepos/customProperties/service-tier)
      - must be boolean (/permissions/rules/0/resources/0/selectedRepos/customProperties/service-tier)
      - must NOT have duplicate items (items ## 0 and 1 are identical) (/permissions/rules/0/resources/0/selectedRepos/customProperties/service-tier)
      - must match exactly one schema in oneOf (/permissions/rules/0/resources/0/selectedRepos/customProperties/service-tier)"
  `);
});

it("throws when custom properties are used with all repos", async () => {
  const fixturePath = join(
    fixturesPath,
    "invalid-custom-properties-all-repos.yml",
  );
  const yaml = await readFile(fixturePath, "utf-8");

  expect(
    throws(() =>
      parseProviderConfig(
        { account: "account-self", repo: "repo-self" },
        "path/to/config.yml",
        yaml,
      ),
    ),
  ).toMatchInlineSnapshot(`
    "Parsing of provider configuration failed

    Caused by: Invalid provider configuration:
      - must NOT have additional properties (/permissions/rules/0/resources/0)"
  `);
});

it("throws when custom properties are used with no repos", async () => {
  const fixturePath = join(
    fixturesPath,
    "invalid-custom-properties-no-repos.yml",
  );
  const yaml = await readFile(fixturePath, "utf-8");

  expect(
    throws(() =>
      parseProviderConfig(
        { account: "account-self", repo: "repo-self" },
        "path/to/config.yml",
        yaml,
      ),
    ),
  ).toMatchInlineSnapshot(`
    "Parsing of provider configuration failed

    Caused by: Invalid provider configuration:
      - must NOT have additional properties (/permissions/rules/0/resources/0)"
  `);
});

it("throws when custom properties are used on an account target", async () => {
  const fixturePath = join(
    fixturesPath,
    "invalid-custom-properties-account-target.yml",
  );
  const yaml = await readFile(fixturePath, "utf-8");

  expect(
    throws(() =>
      parseProviderConfig(
        { account: "account-self", repo: "repo-self" },
        "path/to/config.yml",
        yaml,
      ),
    ),
  ).toMatchInlineSnapshot(`
    "Parsing of provider configuration failed

    Caused by: Invalid provider configuration:
      - must NOT have additional properties (/provision/rules/secrets/0/to/github/account)"
  `);
});
