import { expect, it, vi } from "vitest";
import {
  createTestApp,
  createTestInstallation,
  createTestInstallationAccounts,
} from "../test/github-api.js";
import {
  createAppRegistry,
  type AppRegistration,
  type InstallationRegistration,
} from "./app-registry.js";
import { createEnvRef } from "./github-reference.js";
import { createRepoRegistry } from "./repo-registry.js";

vi.mock("@actions/core");

it("finds provisioners for an account", () => {
  const [[orgA], [orgB]] = createTestInstallationAccounts(
    ["Organization", 100, "org-a"],
    ["Organization", 200, "org-b"],
  );
  const appA: AppRegistration = {
    app: createTestApp("App A", { organization_secrets: "write" }),
    issuer: { enabled: false, roles: [] },
    provisioner: { enabled: true },
  };
  const appAInstallationA: InstallationRegistration = {
    installation: createTestInstallation(111, appA.app, orgA, "selected"),
    repos: [],
  };
  const appB: AppRegistration = {
    app: createTestApp("App B", { organization_secrets: "write" }),
    issuer: { enabled: false, roles: [] },
    provisioner: { enabled: true },
  };
  const appBInstallationA: InstallationRegistration = {
    installation: createTestInstallation(121, appB.app, orgA, "selected"),
    repos: [],
  };
  const appC: AppRegistration = {
    app: createTestApp("App C", { organization_secrets: "write" }),
    issuer: { enabled: false, roles: [] },
    provisioner: { enabled: true },
  };
  const appCInstallationA: InstallationRegistration = {
    installation: createTestInstallation(211, appC.app, orgB, "selected"),
    repos: [],
  };

  const appRegistry = createAppRegistry(createRepoRegistry());
  appRegistry.registerApp(appA);
  appRegistry.registerInstallation(appAInstallationA);
  appRegistry.registerApp(appB);
  appRegistry.registerInstallation(appBInstallationA);
  appRegistry.registerApp(appC);
  appRegistry.registerInstallation(appCInstallationA);

  expect(
    appRegistry.findProvisioners({
      target: { account: "org-a" },
      permissions: { organization_secrets: "write" },
    }),
  ).toEqual([appAInstallationA, appBInstallationA]);
});

it("finds provisioners that reach a repo", () => {
  const [[orgA, [repoA, repoB, repoC]]] = createTestInstallationAccounts([
    "Organization",
    100,
    "org-a",
    ["repo-a", "repo-b", "repo-c"],
  ]);
  const appA: AppRegistration = {
    app: createTestApp("App A", { secrets: "write" }),
    issuer: { enabled: false, roles: [] },
    provisioner: { enabled: true },
  };
  const appAInstallationA: InstallationRegistration = {
    installation: createTestInstallation(111, appA.app, orgA, "selected"),
    repos: [repoA],
  };
  const appB: AppRegistration = {
    app: createTestApp("App B", { secrets: "write" }),
    issuer: { enabled: false, roles: [] },
    provisioner: { enabled: true },
  };
  const appBInstallationA: InstallationRegistration = {
    installation: createTestInstallation(121, appB.app, orgA, "selected"),
    repos: [repoB],
  };
  const appC: AppRegistration = {
    app: createTestApp("App C", { secrets: "write" }),
    issuer: { enabled: false, roles: [] },
    provisioner: { enabled: true },
  };
  const appCInstallationA: InstallationRegistration = {
    installation: createTestInstallation(131, appC.app, orgA, "selected"),
    repos: [repoB, repoC],
  };

  const appRegistry = createAppRegistry(createRepoRegistry());
  appRegistry.registerApp(appA);
  appRegistry.registerInstallation(appAInstallationA);
  appRegistry.registerApp(appB);
  appRegistry.registerInstallation(appBInstallationA);
  appRegistry.registerApp(appC);
  appRegistry.registerInstallation(appCInstallationA);

  expect(
    appRegistry.findProvisioners({
      target: { account: "org-a", repo: "repo-a" },
      permissions: { secrets: "write" },
    }),
  ).toEqual([appAInstallationA]);
  expect(
    appRegistry.findProvisioners({
      target: { account: "org-a", repo: "repo-b" },
      permissions: { secrets: "write" },
    }),
  ).toEqual([appBInstallationA, appCInstallationA]);
  expect(
    appRegistry.findProvisioners({
      target: { account: "org-a", repo: "repo-z" },
      permissions: { secrets: "write" },
    }),
  ).toHaveLength(0);
});

it("doesn't mix up repos with the same name in different accounts", () => {
  const [[orgA, [repoA]], [orgB, [repoB]]] = createTestInstallationAccounts(
    ["Organization", 100, "org-a", ["repo-a"]],
    ["Organization", 200, "org-b", ["repo-a"]],
  );
  const appA: AppRegistration = {
    app: createTestApp("App A", { secrets: "write" }),
    issuer: { enabled: false, roles: [] },
    provisioner: { enabled: true },
  };
  const appAInstallationA: InstallationRegistration = {
    installation: createTestInstallation(111, appA.app, orgA, "selected"),
    repos: [repoA],
  };
  const appB: AppRegistration = {
    app: createTestApp("App B", { secrets: "write" }),
    issuer: { enabled: false, roles: [] },
    provisioner: { enabled: true },
  };
  const appBInstallationB: InstallationRegistration = {
    installation: createTestInstallation(211, appB.app, orgB, "selected"),
    repos: [repoB],
  };

  const appRegistry = createAppRegistry(createRepoRegistry());
  appRegistry.registerApp(appA);
  appRegistry.registerInstallation(appAInstallationA);
  appRegistry.registerApp(appB);
  appRegistry.registerInstallation(appBInstallationB);

  expect(
    appRegistry.findProvisioners({
      target: { account: "org-a", repo: "repo-a" },
      permissions: { secrets: "write" },
    }),
  ).toEqual([appAInstallationA]);
  expect(
    appRegistry.findProvisioners({
      target: { account: "org-b", repo: "repo-a" },
      permissions: { secrets: "write" },
    }),
  ).toEqual([appBInstallationB]);
  expect(
    appRegistry.findProvisioners({
      target: { account: "org-c", repo: "repo-a" },
      permissions: { secrets: "write" },
    }),
  ).toHaveLength(0);
});

it("finds provisioners for environment targets through their repo", () => {
  const [[orgA, [repoA]]] = createTestInstallationAccounts([
    "Organization",
    100,
    "org-a",
    ["repo-a"],
  ]);
  const appA: AppRegistration = {
    app: createTestApp("App A", { environments: "write" }),
    issuer: { enabled: false, roles: [] },
    provisioner: { enabled: true },
  };
  const appAInstallationA: InstallationRegistration = {
    installation: createTestInstallation(111, appA.app, orgA, "selected"),
    repos: [repoA],
  };

  const appRegistry = createAppRegistry(createRepoRegistry());
  appRegistry.registerApp(appA);
  appRegistry.registerInstallation(appAInstallationA);

  expect(
    appRegistry.findProvisioners({
      target: createEnvRef("org-a", "repo-a", "env-a"),
      permissions: { environments: "write" },
    }),
  ).toEqual([appAInstallationA]);
});

it("excludes suspended installations", () => {
  const [[orgA]] = createTestInstallationAccounts([
    "Organization",
    100,
    "org-a",
  ]);
  const appA: AppRegistration = {
    app: createTestApp("App A", { organization_secrets: "write" }),
    issuer: { enabled: false, roles: [] },
    provisioner: { enabled: true },
  };
  const appAInstallationA: InstallationRegistration = {
    installation: createTestInstallation(111, appA.app, orgA, "selected"),
    repos: [],
  };
  const appB: AppRegistration = {
    app: createTestApp("App B", { organization_secrets: "write" }),
    issuer: { enabled: false, roles: [] },
    provisioner: { enabled: true },
  };
  const appBInstallationA: InstallationRegistration = {
    installation: {
      ...createTestInstallation(121, appB.app, orgA, "selected"),
      suspended_at: "2001-02-03T04:05:06Z",
    },
    repos: [],
  };

  const appRegistry = createAppRegistry(createRepoRegistry());
  appRegistry.registerApp(appA);
  appRegistry.registerInstallation(appAInstallationA);
  appRegistry.registerApp(appB);
  appRegistry.registerInstallation(appBInstallationA);

  expect(
    appRegistry.findProvisioners({
      target: { account: "org-a" },
      permissions: { organization_secrets: "write" },
    }),
  ).toEqual([appAInstallationA]);
});

it("excludes installations without the required permission", () => {
  const [[orgA]] = createTestInstallationAccounts([
    "Organization",
    100,
    "org-a",
  ]);
  const appA: AppRegistration = {
    app: createTestApp("App A", { organization_secrets: "read" }),
    issuer: { enabled: false, roles: [] },
    provisioner: { enabled: true },
  };
  const appAInstallationA: InstallationRegistration = {
    installation: createTestInstallation(111, appA.app, orgA, "selected"),
    repos: [],
  };
  const appB: AppRegistration = {
    app: createTestApp("App B", { organization_secrets: "write" }),
    issuer: { enabled: false, roles: [] },
    provisioner: { enabled: true },
  };
  const appBInstallationA: InstallationRegistration = {
    installation: createTestInstallation(121, appB.app, orgA, "selected"),
    repos: [],
  };

  const appRegistry = createAppRegistry(createRepoRegistry());
  appRegistry.registerApp(appA);
  appRegistry.registerInstallation(appAInstallationA);
  appRegistry.registerApp(appB);
  appRegistry.registerInstallation(appBInstallationA);

  expect(
    appRegistry.findProvisioners({
      target: { account: "org-a" },
      permissions: { organization_secrets: "write" },
    }),
  ).toEqual([appBInstallationA]);
});

it("requires every permission, not just one of them", () => {
  const [[orgA]] = createTestInstallationAccounts([
    "Organization",
    100,
    "org-a",
  ]);
  const appA: AppRegistration = {
    app: createTestApp("App A", { organization_secrets: "write" }),
    issuer: { enabled: false, roles: [] },
    provisioner: { enabled: true },
  };
  const appAInstallationA: InstallationRegistration = {
    installation: createTestInstallation(111, appA.app, orgA, "selected"),
    repos: [],
  };
  const appB: AppRegistration = {
    app: createTestApp("App B", {
      organization_secrets: "write",
      organization_dependabot_secrets: "write",
    }),
    issuer: { enabled: false, roles: [] },
    provisioner: { enabled: true },
  };
  const appBInstallationA: InstallationRegistration = {
    installation: createTestInstallation(121, appB.app, orgA, "selected"),
    repos: [],
  };

  const appRegistry = createAppRegistry(createRepoRegistry());
  appRegistry.registerApp(appA);
  appRegistry.registerInstallation(appAInstallationA);
  appRegistry.registerApp(appB);
  appRegistry.registerInstallation(appBInstallationA);

  expect(
    appRegistry.findProvisioners({
      target: { account: "org-a" },
      permissions: {
        organization_secrets: "write",
        organization_dependabot_secrets: "write",
      },
    }),
  ).toEqual([appBInstallationA]);
});

it("accepts a higher access level than the requirement", () => {
  const [[orgA]] = createTestInstallationAccounts([
    "Organization",
    100,
    "org-a",
  ]);
  const appA: AppRegistration = {
    app: createTestApp("App A", { organization_secrets: "admin" }),
    issuer: { enabled: false, roles: [] },
    provisioner: { enabled: true },
  };
  const appAInstallationA: InstallationRegistration = {
    installation: createTestInstallation(111, appA.app, orgA, "selected"),
    repos: [],
  };

  const appRegistry = createAppRegistry(createRepoRegistry());
  appRegistry.registerApp(appA);
  appRegistry.registerInstallation(appAInstallationA);

  expect(
    appRegistry.findProvisioners({
      target: { account: "org-a" },
      permissions: { organization_secrets: "write" },
    }),
  ).toEqual([appAInstallationA]);
});

it("doesn't find provisioners for an unknown account", () => {
  const [[orgA]] = createTestInstallationAccounts([
    "Organization",
    100,
    "org-a",
  ]);
  const appA: AppRegistration = {
    app: createTestApp("App A", { organization_secrets: "write" }),
    issuer: { enabled: true, roles: ["role-a"] },
    provisioner: { enabled: false },
  };
  const appAInstallationA: InstallationRegistration = {
    installation: createTestInstallation(111, appA.app, orgA, "selected"),
    repos: [],
  };

  const appRegistry = createAppRegistry(createRepoRegistry());
  appRegistry.registerApp(appA);
  appRegistry.registerInstallation(appAInstallationA);

  expect(
    appRegistry.findProvisioners({
      target: { account: "org-x" },
      permissions: { organization_secrets: "write" },
    }),
  ).toHaveLength(0);
});

it("doesn't find provisioners from non-provisioner apps", () => {
  const [[orgA, [repoA]]] = createTestInstallationAccounts([
    "Organization",
    100,
    "org-a",
    ["repo-a"],
  ]);
  const appA: AppRegistration = {
    app: createTestApp("App A", { secrets: "write" }),
    issuer: { enabled: true, roles: [] },
    provisioner: { enabled: false },
  };
  const appAInstallationA: InstallationRegistration = {
    installation: createTestInstallation(111, appA.app, orgA, "all"),
    repos: [repoA],
  };

  const appRegistry = createAppRegistry(createRepoRegistry());
  appRegistry.registerApp(appA);
  appRegistry.registerInstallation(appAInstallationA);

  expect(
    appRegistry.findProvisioners({
      target: { account: "org-a" },
      permissions: { organization_secrets: "write" },
    }),
  ).toHaveLength(0);
  expect(
    appRegistry.findProvisioners({
      target: { account: "org-a", repo: "repo-a" },
      permissions: { secrets: "write" },
    }),
  ).toHaveLength(0);
});
