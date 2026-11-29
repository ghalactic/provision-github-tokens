import { Octokit } from "@octokit/action";
import { expect, it } from "vitest";
import {
  createTestApps,
  createTestInstallationAccounts,
} from "../test/github-api.js";
import {
  createAppRegistry,
  type AppRegistration,
  type InstallationRegistration,
} from "./app-registry.js";
import { createOctokitFactory } from "./octokit.js";
import { createFindProvisionerOctokit } from "./provisioner-octokit.js";
import { createRepoRegistry } from "./repo-registry.js";
import type { AppInput } from "./type/input.js";

it("can find octokit instances for provisioners", () => {
  const octokitFactory = createOctokitFactory();

  const [[accountA, [repoA]]] = createTestInstallationAccounts([
    "Organization",
    100,
    "account-a",
    ["repo-a"],
  ]);
  const [[appA, [appAInstallationA]]] = createTestApps([
    "App A",
    { contents: "read", metadata: "read" },
    [[accountA]],
  ]);
  const appRegA: AppRegistration = {
    app: appA,
    issuer: { enabled: false, roles: [] },
    provisioner: { enabled: true },
  };
  const appAInstallationRegA: InstallationRegistration = {
    installation: appAInstallationA,
    repos: [repoA],
  };
  const appRegistry = createAppRegistry(createRepoRegistry());
  appRegistry.registerApp(appRegA);
  appRegistry.registerInstallation(appAInstallationRegA);

  const appsInput: AppInput[] = [
    {
      appId: appA.id,
      privateKey: appA.privateKey,
      issuer: { enabled: false, roles: [] },
      provisioner: { enabled: true },
    },
  ];
  const findProvisionerOctokit = createFindProvisionerOctokit(
    octokitFactory,
    appRegistry,
    appsInput,
  );

  const actualA = findProvisionerOctokit({
    target: { account: "account-a" },
    permissions: { contents: "read" },
  });
  const actualB = findProvisionerOctokit({
    target: { account: "account-a" },
    permissions: { contents: "read" },
  });

  expect(actualA).toHaveLength(1);
  expect(actualA[0].octokit).toBeInstanceOf(Octokit);
  expect(actualA[0].provisioner).toEqual(appAInstallationRegA);
  expect(actualB[0].octokit).toBe(actualA[0].octokit);
  expect(actualB[0].provisioner).toBe(actualA[0].provisioner);
});

it("returns an empty list if no matching installation is found", () => {
  const octokitFactory = createOctokitFactory();

  const [[accountA, [repoA]]] = createTestInstallationAccounts([
    "Organization",
    100,
    "account-a",
    ["repo-a"],
  ]);
  const [[appA, [appAInstallationA]]] = createTestApps([
    "App A",
    { contents: "read", metadata: "read" },
    [[accountA]],
  ]);
  const appRegA: AppRegistration = {
    app: appA,
    issuer: { enabled: false, roles: [] },
    provisioner: { enabled: true },
  };
  const appAInstallationRegA: InstallationRegistration = {
    installation: appAInstallationA,
    repos: [repoA],
  };
  const appRegistry = createAppRegistry(createRepoRegistry());
  appRegistry.registerApp(appRegA);
  appRegistry.registerInstallation(appAInstallationRegA);

  const appsInput: AppInput[] = [
    {
      appId: appA.id,
      privateKey: appA.privateKey,
      issuer: { enabled: false, roles: [] },
      provisioner: { enabled: true },
    },
  ];
  const findProvisionerOctokit = createFindProvisionerOctokit(
    octokitFactory,
    appRegistry,
    appsInput,
  );

  const actualA = findProvisionerOctokit({
    target: { account: "account-b" },
    permissions: { contents: "read" },
  });

  expect(actualA).toEqual([]);
});
