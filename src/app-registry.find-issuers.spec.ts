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
import { createRepoRef } from "./github-reference.js";
import { createRepoRegistry } from "./repo-registry.js";

vi.mock("@actions/core");

it("finds issuers for all repos in an account with one permission", () => {
  const [[orgA]] = createTestInstallationAccounts([
    "Organization",
    100,
    "org-a",
  ]);
  const appA: AppRegistration = {
    app: createTestApp("App A", { contents: "write" }),
    issuer: { enabled: true, roles: ["role-a"] },
    provisioner: { enabled: false },
  };
  const appAInstallationA: InstallationRegistration = {
    installation: createTestInstallation(111, appA.app, orgA, "all"),
    repos: [],
  };

  const appRegistry = createAppRegistry(createRepoRegistry());
  appRegistry.registerApp(appA);
  appRegistry.registerInstallation(appAInstallationA);

  expect(
    appRegistry.findIssuers({
      account: orgA.login,
      repos: "all",
      permissions: { contents: "write" },
      role: "role-a",
    }),
  ).toEqual([appAInstallationA]);
  expect(
    appRegistry.findIssuers({
      account: orgA.login,
      repos: [createRepoRef(orgA.login, "repo-a")],
      permissions: { contents: "write" },
      role: "role-a",
    }),
  ).toEqual([appAInstallationA]);
});

it("finds issuers for one selected repo with one permission", () => {
  const [[orgA, [repoA]]] = createTestInstallationAccounts([
    "Organization",
    100,
    "org-a",
    ["repo-a"],
  ]);
  const appA: AppRegistration = {
    app: createTestApp("App A", { contents: "write" }),
    issuer: { enabled: true, roles: ["role-a"] },
    provisioner: { enabled: false },
  };
  const appAInstallationA: InstallationRegistration = {
    installation: createTestInstallation(111, appA.app, orgA, "selected"),
    repos: [repoA],
  };

  const appRegistry = createAppRegistry(createRepoRegistry());
  appRegistry.registerApp(appA);
  appRegistry.registerInstallation(appAInstallationA);

  expect(
    appRegistry.findIssuers({
      account: orgA.login,
      repos: [createRepoRef(orgA.login, repoA.name)],
      permissions: { contents: "write" },
      role: "role-a",
    }),
  ).toEqual([appAInstallationA]);
});

it("finds issuers for multiple selected repos with multiple permissions", () => {
  const [[orgA, [repoA, repoB]]] = createTestInstallationAccounts([
    "Organization",
    100,
    "org-a",
    ["repo-a", "repo-b"],
  ]);
  const appA: AppRegistration = {
    app: createTestApp("App A", {
      contents: "write",
      metadata: "read",
    }),
    issuer: { enabled: true, roles: ["role-a"] },
    provisioner: { enabled: false },
  };
  const appAInstallationA: InstallationRegistration = {
    installation: createTestInstallation(111, appA.app, orgA, "selected"),
    repos: [repoA, repoB],
  };

  const appRegistry = createAppRegistry(createRepoRegistry());
  appRegistry.registerApp(appA);
  appRegistry.registerInstallation(appAInstallationA);

  expect(
    appRegistry.findIssuers({
      account: orgA.login,
      repos: [
        createRepoRef(orgA.login, repoA.name),
        createRepoRef(orgA.login, repoB.name),
      ],
      permissions: { contents: "write", metadata: "read" },
      role: "role-a",
    }),
  ).toEqual([appAInstallationA]);
});

it("finds issuers for no repos", () => {
  const [[orgA]] = createTestInstallationAccounts([
    "Organization",
    100,
    "org-a",
  ]);
  const appA: AppRegistration = {
    app: createTestApp("App A", { metadata: "read" }),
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
    appRegistry.findIssuers({
      account: orgA.login,
      repos: [],
      permissions: { metadata: "read" },
      role: "role-a",
    }),
  ).toEqual([appAInstallationA]);
});

it("doesn't find account-only issuers from another account", () => {
  const [[orgA], [orgB, [repoB]]] = createTestInstallationAccounts(
    ["Organization", 100, "org-a"],
    ["Organization", 200, "org-b", ["repo-b"]],
  );
  const appA: AppRegistration = {
    app: createTestApp("App A", { metadata: "read" }),
    issuer: { enabled: true, roles: ["role-a"] },
    provisioner: { enabled: false },
  };
  const appAInstallationB: InstallationRegistration = {
    installation: createTestInstallation(112, appA.app, orgB, "selected"),
    repos: [repoB],
  };

  const appRegistry = createAppRegistry(createRepoRegistry());
  appRegistry.registerApp(appA);
  appRegistry.registerInstallation(appAInstallationB);

  expect(
    appRegistry.findIssuers({
      account: orgA.login,
      repos: [],
      permissions: { metadata: "read" },
      role: "role-a",
    }),
  ).toHaveLength(0);
});

it.each([
  ["read", "write"],
  ["read", "admin"],
  ["write", "admin"],
] as const)(
  "finds issuers when it has higher access (want %s, have %s)",
  (want, have) => {
    const [[orgA, [repoA]]] = createTestInstallationAccounts([
      "Organization",
      100,
      "org-a",
      ["repo-a"],
    ]);
    const appA: AppRegistration = {
      app: createTestApp("App A", { repository_projects: have }),
      issuer: { enabled: true, roles: ["role-a"] },
      provisioner: { enabled: false },
    };
    const appAInstallationA: InstallationRegistration = {
      installation: createTestInstallation(111, appA.app, orgA, "selected"),
      repos: [repoA],
    };

    const appRegistry = createAppRegistry(createRepoRegistry());
    appRegistry.registerApp(appA);
    appRegistry.registerInstallation(appAInstallationA);

    expect(
      appRegistry.findIssuers({
        account: orgA.login,
        repos: [createRepoRef(orgA.login, repoA.name)],
        permissions: { repository_projects: want },
        role: "role-a",
      }),
    ).toEqual([appAInstallationA]);
  },
);

it("finds issuers for the correct account when there are multiple installations", () => {
  const [[orgA], [orgB]] = createTestInstallationAccounts(
    ["Organization", 100, "org-a"],
    ["Organization", 200, "org-b"],
  );
  const appA: AppRegistration = {
    app: createTestApp("App A", { metadata: "read" }),
    issuer: { enabled: true, roles: [] },
    provisioner: { enabled: false },
  };
  const appAInstallationA: InstallationRegistration = {
    installation: createTestInstallation(111, appA.app, orgA, "all"),
    repos: [],
  };
  const appAInstallationB: InstallationRegistration = {
    installation: createTestInstallation(112, appA.app, orgB, "all"),
    repos: [],
  };

  const appRegistry = createAppRegistry(createRepoRegistry());
  appRegistry.registerApp(appA);
  appRegistry.registerInstallation(appAInstallationA);
  appRegistry.registerInstallation(appAInstallationB);

  expect(
    appRegistry.findIssuers({
      account: orgA.login,
      repos: "all",
      permissions: { metadata: "read" },
    }),
  ).toEqual([appAInstallationA]);
  expect(
    appRegistry.findIssuers({
      account: orgA.login,
      repos: [],
      permissions: { metadata: "read" },
    }),
  ).toEqual([appAInstallationA]);
  expect(
    appRegistry.findIssuers({
      account: orgB.login,
      repos: "all",
      permissions: { metadata: "read" },
    }),
  ).toEqual([appAInstallationB]);
  expect(
    appRegistry.findIssuers({
      account: orgB.login,
      repos: [],
      permissions: { metadata: "read" },
    }),
  ).toEqual([appAInstallationB]);
});

it("finds issuers by role", () => {
  const [[orgA, [repoA, repoB, repoC, repoD]]] = createTestInstallationAccounts(
    ["Organization", 100, "org-a", ["repo-a", "repo-b", "repo-c", "repo-d"]],
  );
  const appA: AppRegistration = {
    app: createTestApp("App A", { contents: "write" }),
    issuer: { enabled: true, roles: [] },
    provisioner: { enabled: false },
  };
  const appAInstallationA: InstallationRegistration = {
    installation: createTestInstallation(111, appA.app, orgA, "all"),
    repos: [],
  };
  const appB: AppRegistration = {
    app: createTestApp("App B", { contents: "write" }),
    issuer: { enabled: true, roles: ["role-a"] },
    provisioner: { enabled: false },
  };
  const appBInstallationA: InstallationRegistration = {
    installation: createTestInstallation(121, appB.app, orgA, "selected"),
    repos: [repoA, repoB],
  };
  const appC: AppRegistration = {
    app: createTestApp("App C", { contents: "write" }),
    issuer: { enabled: true, roles: ["role-b"] },
    provisioner: { enabled: false },
  };
  const appCInstallationA: InstallationRegistration = {
    installation: createTestInstallation(131, appC.app, orgA, "selected"),
    repos: [repoA, repoB, repoC],
  };
  const appD: AppRegistration = {
    app: createTestApp("App D", { contents: "write" }),
    issuer: { enabled: true, roles: ["role-a", "role-b"] },
    provisioner: { enabled: false },
  };
  const appDInstallationA: InstallationRegistration = {
    installation: createTestInstallation(141, appD.app, orgA, "selected"),
    repos: [repoB, repoC, repoD],
  };

  const appRegistry = createAppRegistry(createRepoRegistry());
  appRegistry.registerApp(appA);
  appRegistry.registerInstallation(appAInstallationA);
  appRegistry.registerApp(appB);
  appRegistry.registerInstallation(appBInstallationA);
  appRegistry.registerApp(appC);
  appRegistry.registerInstallation(appCInstallationA);
  appRegistry.registerApp(appD);
  appRegistry.registerInstallation(appDInstallationA);

  expect(
    appRegistry.findIssuers({
      account: orgA.login,
      repos: [createRepoRef(orgA.login, repoA.name)],
      permissions: { contents: "write" },
      role: "role-a",
    }),
  ).toEqual([appBInstallationA]);
  expect(
    appRegistry.findIssuers({
      account: orgA.login,
      repos: [createRepoRef(orgA.login, repoB.name)],
      permissions: { contents: "write" },
      role: "role-a",
    }),
  ).toEqual([appBInstallationA, appDInstallationA]);
  expect(
    appRegistry.findIssuers({
      account: orgA.login,
      repos: [createRepoRef(orgA.login, repoC.name)],
      permissions: { contents: "write" },
      role: "role-a",
    }),
  ).toEqual([appDInstallationA]);
  expect(
    appRegistry.findIssuers({
      account: orgA.login,
      repos: [createRepoRef(orgA.login, repoA.name)],
      permissions: { contents: "write" },
      role: "role-b",
    }),
  ).toEqual([appCInstallationA]);
  expect(
    appRegistry.findIssuers({
      account: orgA.login,
      repos: [createRepoRef(orgA.login, repoD.name)],
      permissions: { contents: "write" },
      role: "role-b",
    }),
  ).toEqual([appDInstallationA]);
});

it("finds issuers for read access when the role is undefined", () => {
  const [[orgA]] = createTestInstallationAccounts([
    "Organization",
    100,
    "org-a",
  ]);
  const appA: AppRegistration = {
    app: createTestApp("App A", { contents: "write" }),
    issuer: { enabled: true, roles: [] },
    provisioner: { enabled: false },
  };
  const appAInstallationA: InstallationRegistration = {
    installation: createTestInstallation(111, appA.app, orgA, "all"),
    repos: [],
  };
  const appB: AppRegistration = {
    app: createTestApp("App B", {
      contents: "write",
      repository_projects: "admin",
    }),
    issuer: { enabled: true, roles: [] },
    provisioner: { enabled: false },
  };
  const appBInstallationA: InstallationRegistration = {
    installation: createTestInstallation(121, appB.app, orgA, "all"),
    repos: [],
  };

  const appRegistry = createAppRegistry(createRepoRegistry());
  appRegistry.registerApp(appA);
  appRegistry.registerInstallation(appAInstallationA);
  appRegistry.registerApp(appB);
  appRegistry.registerInstallation(appBInstallationA);

  expect(
    appRegistry.findIssuers({
      account: orgA.login,
      repos: [],
      permissions: { contents: "read" },
    }),
  ).toEqual([appAInstallationA, appBInstallationA]);
  expect(
    appRegistry.findIssuers({
      account: orgA.login,
      repos: [],
      permissions: { repository_projects: "read" },
    }),
  ).toEqual([appBInstallationA]);
});

it("doesn't find issuers for write or admin access when the role is undefined", () => {
  const [[orgA]] = createTestInstallationAccounts([
    "Organization",
    100,
    "org-a",
  ]);
  const appA: AppRegistration = {
    app: createTestApp("App A", {
      contents: "write",
      repository_projects: "admin",
    }),
    issuer: { enabled: true, roles: [] },
    provisioner: { enabled: false },
  };
  const appAInstallationA: InstallationRegistration = {
    installation: createTestInstallation(111, appA.app, orgA, "all"),
    repos: [],
  };

  const appRegistry = createAppRegistry(createRepoRegistry());
  appRegistry.registerApp(appA);
  appRegistry.registerInstallation(appAInstallationA);

  expect(
    appRegistry.findIssuers({
      account: orgA.login,
      repos: [],
      permissions: { contents: "write" },
    }),
  ).toHaveLength(0);
  expect(
    appRegistry.findIssuers({
      account: orgA.login,
      repos: [],
      permissions: { repository_projects: "admin" },
    }),
  ).toHaveLength(0);
});

it("doesn't find issuers when it can't access all repos in an account", () => {
  const [[orgA, [repoA]]] = createTestInstallationAccounts([
    "Organization",
    100,
    "org-a",
    ["repo-a"],
  ]);
  const appA: AppRegistration = {
    app: createTestApp("App A", { contents: "write" }),
    issuer: { enabled: true, roles: ["role-a"] },
    provisioner: { enabled: false },
  };
  const appAInstallationA: InstallationRegistration = {
    installation: createTestInstallation(111, appA.app, orgA, "selected"),
    repos: [repoA],
  };

  const appRegistry = createAppRegistry(createRepoRegistry());
  appRegistry.registerApp(appA);
  appRegistry.registerInstallation(appAInstallationA);

  expect(
    appRegistry.findIssuers({
      account: orgA.login,
      repos: "all",
      permissions: { contents: "write" },
      role: "role-a",
    }),
  ).toHaveLength(0);
});

it("doesn't find issuers for an unknown account", () => {
  const [[orgA, [repoA]]] = createTestInstallationAccounts([
    "Organization",
    100,
    "org-a",
    ["repo-a"],
  ]);
  const appA: AppRegistration = {
    app: createTestApp("App A", { contents: "write" }),
    issuer: { enabled: true, roles: ["role-a"] },
    provisioner: { enabled: false },
  };
  const appAInstallationA: InstallationRegistration = {
    installation: createTestInstallation(111, appA.app, orgA, "selected"),
    repos: [repoA],
  };

  const appRegistry = createAppRegistry(createRepoRegistry());
  appRegistry.registerApp(appA);
  appRegistry.registerInstallation(appAInstallationA);

  expect(
    appRegistry.findIssuers({
      account: "account-x",
      repos: [createRepoRef("account-x", repoA.name)],
      permissions: { contents: "write" },
      role: "role-a",
    }),
  ).toHaveLength(0);
});

it("doesn't find issuers for an unknown repo", () => {
  const [[orgA, [repoA]]] = createTestInstallationAccounts([
    "Organization",
    100,
    "org-a",
    ["repo-a"],
  ]);
  const appA: AppRegistration = {
    app: createTestApp("App A", { contents: "write" }),
    issuer: { enabled: true, roles: ["role-a"] },
    provisioner: { enabled: false },
  };
  const appAInstallationA: InstallationRegistration = {
    installation: createTestInstallation(111, appA.app, orgA, "selected"),
    repos: [repoA],
  };

  const appRegistry = createAppRegistry(createRepoRegistry());
  appRegistry.registerApp(appA);
  appRegistry.registerInstallation(appAInstallationA);

  expect(
    appRegistry.findIssuers({
      account: orgA.login,
      repos: [createRepoRef(orgA.login, "repo-x")],
      permissions: { contents: "write" },
      role: "role-a",
    }),
  ).toHaveLength(0);
});

it("doesn't find issuers that can't access all requested repos", () => {
  const [[orgA, [repoA]]] = createTestInstallationAccounts([
    "Organization",
    100,
    "org-a",
    ["repo-a"],
  ]);
  const appA: AppRegistration = {
    app: createTestApp("App A", { contents: "write" }),
    issuer: { enabled: true, roles: ["role-a"] },
    provisioner: { enabled: false },
  };
  const appAInstallationA: InstallationRegistration = {
    installation: createTestInstallation(111, appA.app, orgA, "selected"),
    repos: [repoA],
  };

  const appRegistry = createAppRegistry(createRepoRegistry());
  appRegistry.registerApp(appA);
  appRegistry.registerInstallation(appAInstallationA);

  expect(
    appRegistry.findIssuers({
      account: orgA.login,
      repos: [
        createRepoRef(orgA.login, repoA.name),
        createRepoRef(orgA.login, "repo-x"),
      ],
      permissions: { contents: "write" },
      role: "role-a",
    }),
  ).toHaveLength(0);
});

it("doesn't find issuers that don't have all permissions", () => {
  const [[orgA]] = createTestInstallationAccounts([
    "Organization",
    100,
    "org-a",
  ]);
  const appA: AppRegistration = {
    app: createTestApp("App A", { contents: "write" }),
    issuer: { enabled: true, roles: ["role-a"] },
    provisioner: { enabled: false },
  };
  const appAInstallationA: InstallationRegistration = {
    installation: createTestInstallation(111, appA.app, orgA, "all"),
    repos: [],
  };

  const appRegistry = createAppRegistry(createRepoRegistry());
  appRegistry.registerApp(appA);
  appRegistry.registerInstallation(appAInstallationA);

  expect(
    appRegistry.findIssuers({
      account: orgA.login,
      repos: [createRepoRef(orgA.login, "repo-a")],
      permissions: { contents: "write", metadata: "read" },
      role: "role-a",
    }),
  ).toHaveLength(0);
});

it.each([
  ["write", "read"],
  ["admin", "read"],
  ["admin", "write"],
] as const)(
  "doesn't find issuers when it has lower access (want %s, have %s)",
  (want, have) => {
    const [[orgA]] = createTestInstallationAccounts([
      "Organization",
      100,
      "org-a",
    ]);
    const appA: AppRegistration = {
      app: createTestApp("App A", { repository_projects: have }),
      issuer: { enabled: true, roles: ["role-a"] },
      provisioner: { enabled: false },
    };
    const appAInstallationA: InstallationRegistration = {
      installation: createTestInstallation(111, appA.app, orgA, "all"),
      repos: [],
    };

    const appRegistry = createAppRegistry(createRepoRegistry());
    appRegistry.registerApp(appA);
    appRegistry.registerInstallation(appAInstallationA);

    expect(
      appRegistry.findIssuers({
        account: orgA.login,
        repos: [createRepoRef(orgA.login, "repo-a")],
        permissions: { repository_projects: want },
        role: "role-a",
      }),
    ).toHaveLength(0);
  },
);

it("doesn't find issuers for no permissions", () => {
  const [[orgA]] = createTestInstallationAccounts([
    "Organization",
    100,
    "org-a",
  ]);
  const appA: AppRegistration = {
    app: createTestApp("App A"),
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
    appRegistry.findIssuers({
      account: orgA.login,
      repos: [],
      permissions: {},
      role: "role-a",
    }),
  ).toHaveLength(0);
});

it("excludes suspended installations", () => {
  const [[orgA]] = createTestInstallationAccounts([
    "Organization",
    100,
    "org-a",
  ]);
  const appA: AppRegistration = {
    app: createTestApp("App A", { contents: "write" }),
    issuer: { enabled: true, roles: ["role-a"] },
    provisioner: { enabled: false },
  };
  const appAInstallationA: InstallationRegistration = {
    installation: createTestInstallation(111, appA.app, orgA, "all"),
    repos: [],
  };
  const appB: AppRegistration = {
    app: createTestApp("App B", { contents: "write" }),
    issuer: { enabled: true, roles: ["role-a"] },
    provisioner: { enabled: false },
  };
  const appBInstallationA: InstallationRegistration = {
    installation: {
      ...createTestInstallation(121, appB.app, orgA, "all"),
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
    appRegistry.findIssuers({
      account: orgA.login,
      repos: "all",
      permissions: { contents: "write" },
      role: "role-a",
    }),
  ).toEqual([appAInstallationA]);
});

it("doesn't find issuers from non-issuer apps", () => {
  const [[orgA]] = createTestInstallationAccounts([
    "Organization",
    100,
    "org-a",
  ]);
  const appA: AppRegistration = {
    app: createTestApp("App A", { contents: "write" }),
    issuer: { enabled: false, roles: ["role-a"] },
    provisioner: { enabled: true },
  };
  const appAInstallationA: InstallationRegistration = {
    installation: createTestInstallation(111, appA.app, orgA, "all"),
    repos: [],
  };

  const appRegistry = createAppRegistry(createRepoRegistry());
  appRegistry.registerApp(appA);
  appRegistry.registerInstallation(appAInstallationA);

  expect(
    appRegistry.findIssuers({
      account: orgA.login,
      repos: "all",
      permissions: { contents: "read" },
    }),
  ).toHaveLength(0);
  expect(
    appRegistry.findIssuers({
      account: orgA.login,
      repos: "all",
      permissions: { contents: "write" },
      role: "role-a",
    }),
  ).toHaveLength(0);
});
