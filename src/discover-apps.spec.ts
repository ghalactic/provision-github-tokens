import { RequestError } from "@octokit/request-error";
import { beforeEach, expect, it, vi } from "vitest";
import {
  __getOutput,
  __reset as __resetCore,
} from "../__mocks__/@actions/core.js";
import {
  __reset as __resetOctokit,
  __setApps,
  __setErrors,
  __setInstallations,
} from "../__mocks__/@octokit/action.js";
import {
  createTestApp,
  createTestApps,
  createTestInstallationAccounts,
  createTestProvisionerPermissions,
} from "../test/github-api.js";
import { createAppRegistry } from "./app-registry.js";
import { discoverApps } from "./discover-apps.js";
import { createOctokitFactory } from "./octokit.js";
import { createRepoRegistry } from "./repo-registry.js";

vi.mock("@actions/core");
vi.mock("@octokit/action");

beforeEach(() => {
  __resetCore();
  __resetOctokit();
});

it("discovers installations with access to all repos", async () => {
  const [[orgA, [repoA, repoB]]] = createTestInstallationAccounts([
    "Organization",
    100,
    "org-a",
    ["repo-a", "repo-b"],
  ]);
  const [[appA, [appAInstallationA]]] = createTestApps([
    "App A",
    { contents: "read" },
    [[orgA]],
  ]);

  __setApps([appA]);
  __setInstallations([[appAInstallationA, [repoA, repoB]]]);

  const octokitFactory = createOctokitFactory();
  const appRegistry = createAppRegistry(createRepoRegistry());
  await discoverApps(octokitFactory, appRegistry, [
    {
      appId: appA.id,
      privateKey: appA.privateKey,
      issuer: {
        enabled: true,
        roles: [],
      },
      provisioner: {
        enabled: false,
      },
    },
  ]);

  expect(__getOutput()).toMatchInlineSnapshot(`
    "::debug::Discovered app "App A" (app-a / 947161494)
    ::debug::App 947161494 is a token issuer with no roles
    ::debug::Discovered app 947161494 installation 4101978852 for account org-a
    ::debug::Installation 4101978852 has permissions {"contents":"read"}
    ::debug::Installation 4101978852 has access to all repos ["org-a/repo-a","org-a/repo-b"]
    ::debug::Discovered 1 installation of "App A"
    Discovered 1 installation of 1 app
    "
  `);
  expect(appRegistry.apps[appA.id]).toEqual({
    issuer: { enabled: true, roles: [] },
    provisioner: { enabled: false },
    app: appA,
  });
  expect(appRegistry.installations[appAInstallationA.id]).toEqual({
    installation: appAInstallationA,
    repos: [repoA, repoB],
  });
});

it("discovers installations with access to selected repos", async () => {
  const [[orgA, [repoA, repoB]]] = createTestInstallationAccounts([
    "Organization",
    100,
    "org-a",
    ["repo-a", "repo-b"],
  ]);
  const [[appA, [appAInstallationA]]] = createTestApps([
    "App A",
    { contents: "read" },
    [[orgA, "selected"]],
  ]);

  __setApps([appA]);
  __setInstallations([[appAInstallationA, [repoA, repoB]]]);

  const octokitFactory = createOctokitFactory();
  const appRegistry = createAppRegistry(createRepoRegistry());
  await discoverApps(octokitFactory, appRegistry, [
    {
      appId: appA.id,
      privateKey: appA.privateKey,
      issuer: {
        enabled: true,
        roles: [],
      },
      provisioner: {
        enabled: false,
      },
    },
  ]);

  expect(__getOutput()).toMatchInlineSnapshot(`
    "::debug::Discovered app "App A" (app-a / 947161494)
    ::debug::App 947161494 is a token issuer with no roles
    ::debug::Discovered app 947161494 installation 4101978852 for account org-a
    ::debug::Installation 4101978852 has permissions {"contents":"read"}
    ::debug::Installation 4101978852 has access to selected repos ["org-a/repo-a","org-a/repo-b"]
    ::debug::Discovered 1 installation of "App A"
    Discovered 1 installation of 1 app
    "
  `);
  expect(appRegistry.apps[appA.id]).toEqual({
    issuer: { enabled: true, roles: [] },
    provisioner: { enabled: false },
    app: appA,
  });
  expect(appRegistry.installations[appAInstallationA.id]).toEqual({
    installation: appAInstallationA,
    repos: [repoA, repoB],
  });
});

it("discovers installations with access to no repos", async () => {
  const [[orgA]] = createTestInstallationAccounts([
    "Organization",
    100,
    "org-a",
  ]);
  const [[appA, [appAInstallationA]]] = createTestApps([
    "App A",
    { members: "read" },
    [[orgA, "selected"]],
  ]);

  __setApps([appA]);
  __setInstallations([[appAInstallationA, []]]);

  const octokitFactory = createOctokitFactory();
  const appRegistry = createAppRegistry(createRepoRegistry());
  await discoverApps(octokitFactory, appRegistry, [
    {
      appId: appA.id,
      privateKey: appA.privateKey,
      issuer: {
        enabled: true,
        roles: [],
      },
      provisioner: {
        enabled: false,
      },
    },
  ]);

  expect(__getOutput()).toMatchInlineSnapshot(`
    "::debug::Discovered app "App A" (app-a / 947161494)
    ::debug::App 947161494 is a token issuer with no roles
    ::debug::Discovered app 947161494 installation 4101978852 for account org-a
    ::debug::Installation 4101978852 has permissions {"members":"read"}
    ::debug::Installation 4101978852 has access to no repos
    ::debug::Discovered 1 installation of "App A"
    Discovered 1 installation of 1 app
    "
  `);
  expect(appRegistry.apps[appA.id]).toEqual({
    issuer: { enabled: true, roles: [] },
    provisioner: { enabled: false },
    app: appA,
  });
  expect(appRegistry.installations[appAInstallationA.id]).toEqual({
    installation: appAInstallationA,
    repos: [],
  });
});

it("discovers installations with no permissions", async () => {
  const [[orgA, [repoA, repoB]]] = createTestInstallationAccounts([
    "Organization",
    100,
    "org-a",
    ["repo-a", "repo-b"],
  ]);
  const [[appA, [appAInstallationA]]] = createTestApps(["App A", {}, [[orgA]]]);

  __setApps([appA]);
  __setInstallations([[appAInstallationA, [repoA, repoB]]]);

  const octokitFactory = createOctokitFactory();
  const appRegistry = createAppRegistry(createRepoRegistry());
  await discoverApps(octokitFactory, appRegistry, [
    {
      appId: appA.id,
      privateKey: appA.privateKey,
      issuer: {
        enabled: true,
        roles: [],
      },
      provisioner: {
        enabled: false,
      },
    },
  ]);

  expect(__getOutput()).toMatchInlineSnapshot(`
    "::debug::Discovered app "App A" (app-a / 947161494)
    ::debug::App 947161494 is a token issuer with no roles
    ::debug::Discovered app 947161494 installation 4101978852 for account org-a
    ::debug::Installation 4101978852 has no permissions
    ::debug::Installation 4101978852 has access to all repos ["org-a/repo-a","org-a/repo-b"]
    ::debug::Discovered 1 installation of "App A"
    Discovered 1 installation of 1 app
    "
  `);
  expect(appRegistry.apps[appA.id]).toEqual({
    issuer: { enabled: true, roles: [] },
    provisioner: { enabled: false },
    app: appA,
  });
  expect(appRegistry.installations[appAInstallationA.id]).toEqual({
    installation: appAInstallationA,
    repos: [repoA, repoB],
  });
});

it("discovers installations with roles", async () => {
  const [[orgA, [repoA, repoB]]] = createTestInstallationAccounts([
    "Organization",
    100,
    "org-a",
    ["repo-a", "repo-b"],
  ]);
  const [[appA, [appAInstallationA]], [appB, [appBInstallationA]]] =
    createTestApps(
      ["App A", { contents: "write" }, [[orgA]]],
      ["App B", { contents: "write" }, [[orgA]]],
    );

  __setApps([appA, appB]);
  __setInstallations([
    [appAInstallationA, [repoA, repoB]],
    [appBInstallationA, [repoA, repoB]],
  ]);

  const octokitFactory = createOctokitFactory();
  const appRegistry = createAppRegistry(createRepoRegistry());
  await discoverApps(octokitFactory, appRegistry, [
    {
      appId: appA.id,
      privateKey: appA.privateKey,
      issuer: {
        enabled: true,
        roles: ["role-a"],
      },
      provisioner: {
        enabled: false,
      },
    },
    {
      appId: appB.id,
      privateKey: appB.privateKey,
      issuer: {
        enabled: true,
        roles: ["role-b", "role-c"],
      },
      provisioner: {
        enabled: false,
      },
    },
  ]);

  expect(__getOutput()).toMatchInlineSnapshot(`
    "::debug::Discovered app "App A" (app-a / 947161494)
    ::debug::App 947161494 is a token issuer with roles ["role-a"]
    ::debug::Discovered app 947161494 installation 4101978852 for account org-a
    ::debug::Installation 4101978852 has permissions {"contents":"write"}
    ::debug::Installation 4101978852 has access to all repos ["org-a/repo-a","org-a/repo-b"]
    ::debug::Discovered 1 installation of "App A"
    ::debug::Discovered app "App B" (app-b / 571481606)
    ::debug::App 571481606 is a token issuer with roles ["role-b","role-c"]
    ::debug::Discovered app 571481606 installation 3349170939 for account org-a
    ::debug::Installation 3349170939 has permissions {"contents":"write"}
    ::debug::Installation 3349170939 has access to all repos ["org-a/repo-a","org-a/repo-b"]
    ::debug::Discovered 1 installation of "App B"
    Discovered 2 installations of 2 apps
    "
  `);
  expect(appRegistry.apps[appA.id]).toEqual({
    issuer: { enabled: true, roles: ["role-a"] },
    provisioner: { enabled: false },
    app: appA,
  });
  expect(appRegistry.installations[appAInstallationA.id]).toEqual({
    installation: appAInstallationA,
    repos: [repoA, repoB],
  });
  expect(appRegistry.apps[appB.id]).toEqual({
    issuer: { enabled: true, roles: ["role-b", "role-c"] },
    provisioner: { enabled: false },
    app: appB,
  });
  expect(appRegistry.installations[appBInstallationA.id]).toEqual({
    installation: appBInstallationA,
    repos: [repoA, repoB],
  });
});

it("discovers provisioner-only installations", async () => {
  const [[orgA, [repoA, repoB]]] = createTestInstallationAccounts([
    "Organization",
    100,
    "org-a",
    ["repo-a", "repo-b"],
  ]);
  const [[appA, [appAInstallationA]]] = createTestApps([
    "App A",
    createTestProvisionerPermissions("Organization"),
    [[orgA]],
  ]);

  __setApps([appA]);
  __setInstallations([[appAInstallationA, [repoA, repoB]]]);

  const octokitFactory = createOctokitFactory();
  const appRegistry = createAppRegistry(createRepoRegistry());
  await discoverApps(octokitFactory, appRegistry, [
    {
      appId: appA.id,
      privateKey: appA.privateKey,
      issuer: {
        enabled: false,
        roles: [],
      },
      provisioner: {
        enabled: true,
      },
    },
  ]);

  expect(__getOutput()).toMatchInlineSnapshot(`
    "::debug::Discovered app "App A" (app-a / 947161494)
    ::debug::App 947161494 is a token provisioner
    ::debug::Discovered app 947161494 installation 4101978852 for account org-a
    ::debug::Installation 4101978852 has permissions {"issues":"write","actions":"read","contents":"read","secrets":"write","agent_secrets":"write","codespaces_secrets":"write","dependabot_secrets":"write","environments":"write","organization_secrets":"write","organization_agent_secrets":"write","organization_codespaces_secrets":"write","organization_dependabot_secrets":"write"}
    ::debug::Installation 4101978852 has access to all repos ["org-a/repo-a","org-a/repo-b"]
    ::debug::Discovered 1 installation of "App A"
    Discovered 1 installation of 1 app
    "
  `);
  expect(appRegistry.apps[appA.id]).toEqual({
    issuer: { enabled: false, roles: [] },
    provisioner: { enabled: true },
    app: appA,
  });
  expect(appRegistry.installations[appAInstallationA.id]).toEqual({
    installation: appAInstallationA,
    repos: [repoA, repoB],
  });
});

it("discovers multiple installations of an app", async () => {
  const [[orgA, [repoA]], [orgB, [repoB]]] = createTestInstallationAccounts(
    ["Organization", 1000, "org-a", ["repo-a"]],
    ["Organization", 2000, "org-b", ["repo-b"]],
  );
  const [[appA, [appAInstallationA, appAInstallationB]]] = createTestApps([
    "App A",
    { contents: "read" },
    [[orgA], [orgB]],
  ]);

  __setApps([appA]);
  __setInstallations([
    [appAInstallationA, [repoA]],
    [appAInstallationB, [repoB]],
  ]);

  const octokitFactory = createOctokitFactory();
  const appRegistry = createAppRegistry(createRepoRegistry());
  await discoverApps(octokitFactory, appRegistry, [
    {
      appId: appA.id,
      privateKey: appA.privateKey,
      issuer: {
        enabled: true,
        roles: [],
      },
      provisioner: {
        enabled: false,
      },
    },
  ]);

  expect(__getOutput()).toMatchInlineSnapshot(`
    "::debug::Discovered app "App A" (app-a / 947161494)
    ::debug::App 947161494 is a token issuer with no roles
    ::debug::Discovered app 947161494 installation 4101978852 for account org-a
    ::debug::Installation 4101978852 has permissions {"contents":"read"}
    ::debug::Installation 4101978852 has access to all repos ["org-a/repo-a"]
    ::debug::Discovered app 947161494 installation 2178626359 for account org-b
    ::debug::Installation 2178626359 has permissions {"contents":"read"}
    ::debug::Installation 2178626359 has access to all repos ["org-b/repo-b"]
    ::debug::Discovered 2 installations of "App A"
    Discovered 2 installations of 1 app
    "
  `);
  expect(appRegistry.apps[appA.id]).toEqual({
    issuer: { enabled: true, roles: [] },
    provisioner: { enabled: false },
    app: appA,
  });
  expect(appRegistry.installations[appAInstallationA.id]).toEqual({
    installation: appAInstallationA,
    repos: [repoA],
  });
  expect(appRegistry.installations[appAInstallationB.id]).toEqual({
    installation: appAInstallationB,
    repos: [repoB],
  });
});

it("discovers multiple apps", async () => {
  const [[orgA, [repoA, repoB]]] = createTestInstallationAccounts([
    "Organization",
    100,
    "org-a",
    ["repo-a", "repo-b"],
  ]);
  const [[appA, [appAInstallationA]], [appB, [appBInstallationA]]] =
    createTestApps(
      ["App A", createTestProvisionerPermissions("Organization"), [[orgA]]],
      ["App B", createTestProvisionerPermissions("Organization"), [[orgA]]],
    );

  __setApps([appA, appB]);
  __setInstallations([
    [appAInstallationA, [repoA, repoB]],
    [appBInstallationA, [repoA, repoB]],
  ]);

  const octokitFactory = createOctokitFactory();
  const appRegistry = createAppRegistry(createRepoRegistry());
  await discoverApps(octokitFactory, appRegistry, [
    {
      appId: appA.id,
      privateKey: appA.privateKey,
      issuer: {
        enabled: true,
        roles: [],
      },
      provisioner: {
        enabled: true,
      },
    },
    {
      appId: appB.id,
      privateKey: appB.privateKey,
      issuer: {
        enabled: true,
        roles: [],
      },
      provisioner: {
        enabled: true,
      },
    },
  ]);

  expect(__getOutput()).toMatchInlineSnapshot(`
    "::debug::Discovered app "App A" (app-a / 947161494)
    ::debug::App 947161494 is a token issuer with no roles
    ::debug::App 947161494 is a token provisioner
    ::debug::Discovered app 947161494 installation 4101978852 for account org-a
    ::debug::Installation 4101978852 has permissions {"issues":"write","actions":"read","contents":"read","secrets":"write","agent_secrets":"write","codespaces_secrets":"write","dependabot_secrets":"write","environments":"write","organization_secrets":"write","organization_agent_secrets":"write","organization_codespaces_secrets":"write","organization_dependabot_secrets":"write"}
    ::debug::Installation 4101978852 has access to all repos ["org-a/repo-a","org-a/repo-b"]
    ::debug::Discovered 1 installation of "App A"
    ::debug::Discovered app "App B" (app-b / 571481606)
    ::debug::App 571481606 is a token issuer with no roles
    ::debug::App 571481606 is a token provisioner
    ::debug::Discovered app 571481606 installation 3349170939 for account org-a
    ::debug::Installation 3349170939 has permissions {"issues":"write","actions":"read","contents":"read","secrets":"write","agent_secrets":"write","codespaces_secrets":"write","dependabot_secrets":"write","environments":"write","organization_secrets":"write","organization_agent_secrets":"write","organization_codespaces_secrets":"write","organization_dependabot_secrets":"write"}
    ::debug::Installation 3349170939 has access to all repos ["org-a/repo-a","org-a/repo-b"]
    ::debug::Discovered 1 installation of "App B"
    Discovered 2 installations of 2 apps
    "
  `);
  expect(appRegistry.apps[appA.id]).toEqual({
    issuer: { enabled: true, roles: [] },
    provisioner: { enabled: true },
    app: appA,
  });
  expect(appRegistry.installations[appAInstallationA.id]).toEqual({
    installation: appAInstallationA,
    repos: [repoA, repoB],
  });
  expect(appRegistry.apps[appB.id]).toEqual({
    issuer: { enabled: true, roles: [] },
    provisioner: { enabled: true },
    app: appB,
  });
  expect(appRegistry.installations[appBInstallationA.id]).toEqual({
    installation: appBInstallationA,
    repos: [repoA, repoB],
  });
});

it("skips apps with incorrect credentials", async () => {
  const [[orgA, [repoA, repoB]]] = createTestInstallationAccounts([
    "Organization",
    100,
    "org-a",
    ["repo-a", "repo-b"],
  ]);
  const [[appA, [appAInstallationA]], [appB, [appBInstallationA]]] =
    createTestApps(
      ["App A", { contents: "read" }, [[orgA]]],
      ["App B", { contents: "read" }, [[orgA]]],
    );

  __setApps([appA, appB]);
  __setInstallations([
    [appAInstallationA, [repoA, repoB]],
    [appBInstallationA, [repoA, repoB]],
  ]);

  const octokitFactory = createOctokitFactory();
  const appRegistry = createAppRegistry(createRepoRegistry());
  await discoverApps(octokitFactory, appRegistry, [
    {
      appId: appA.id,
      privateKey: "incorrect",
      issuer: {
        enabled: true,
        roles: [],
      },
      provisioner: {
        enabled: false,
      },
    },
    {
      appId: appB.id,
      privateKey: appB.privateKey,
      issuer: {
        enabled: true,
        roles: [],
      },
      provisioner: {
        enabled: false,
      },
    },
  ]);

  expect(__getOutput()).toMatchInlineSnapshot(`
    "::debug::App 947161494 has incorrect credentials - skipping
    ::warning::App at index 0 has incorrect credentials - skipping
    ::debug::Discovered app "App B" (app-b / 571481606)
    ::debug::App 571481606 is a token issuer with no roles
    ::debug::Discovered app 571481606 installation 3349170939 for account org-a
    ::debug::Installation 3349170939 has permissions {"contents":"read"}
    ::debug::Installation 3349170939 has access to all repos ["org-a/repo-a","org-a/repo-b"]
    ::debug::Discovered 1 installation of "App B"
    Discovered 1 installation of 2 apps
    "
  `);
  expect(appRegistry.apps[appA.id]).toBeUndefined();
  expect(appRegistry.apps[appB.id]).toEqual({
    issuer: { enabled: true, roles: [] },
    provisioner: { enabled: false },
    app: appB,
  });
  expect(appRegistry.installations[appBInstallationA.id]).toEqual({
    installation: appBInstallationA,
    repos: [repoA, repoB],
  });
});

it("skips non-existent apps", async () => {
  const [[orgA, [repoA, repoB]]] = createTestInstallationAccounts([
    "Organization",
    100,
    "org-a",
    ["repo-a", "repo-b"],
  ]);
  const appX = createTestApp("App X");
  const [[appA, [appAInstallationA]]] = createTestApps([
    "App A",
    { contents: "read" },
    [[orgA]],
  ]);

  __setApps([appA]);
  __setInstallations([[appAInstallationA, [repoA, repoB]]]);

  const octokitFactory = createOctokitFactory();
  const appRegistry = createAppRegistry(createRepoRegistry());
  await discoverApps(octokitFactory, appRegistry, [
    {
      appId: appX.id,
      privateKey: appX.privateKey,
      issuer: {
        enabled: true,
        roles: [],
      },
      provisioner: {
        enabled: false,
      },
    },
    {
      appId: appA.id,
      privateKey: appA.privateKey,
      issuer: {
        enabled: true,
        roles: [],
      },
      provisioner: {
        enabled: false,
      },
    },
  ]);

  expect(__getOutput()).toMatchInlineSnapshot(`
    "::debug::App 804008253 not found - skipping
    ::warning::App at index 0 not found - skipping
    ::debug::Discovered app "App A" (app-a / 947161494)
    ::debug::App 947161494 is a token issuer with no roles
    ::debug::Discovered app 947161494 installation 4101978852 for account org-a
    ::debug::Installation 4101978852 has permissions {"contents":"read"}
    ::debug::Installation 4101978852 has access to all repos ["org-a/repo-a","org-a/repo-b"]
    ::debug::Discovered 1 installation of "App A"
    Discovered 1 installation of 2 apps
    "
  `);
  expect(appRegistry.apps[appX.id]).toBeUndefined();
  expect(appRegistry.apps[appA.id]).toEqual({
    issuer: { enabled: true, roles: [] },
    provisioner: { enabled: false },
    app: appA,
  });
  expect(appRegistry.installations[appAInstallationA.id]).toEqual({
    installation: appAInstallationA,
    repos: [repoA, repoB],
  });
});

it("reports unexpected HTTP statuses", async () => {
  const [[orgA, [repoA, repoB]]] = createTestInstallationAccounts([
    "Organization",
    100,
    "org-a",
    ["repo-a", "repo-b"],
  ]);
  const [
    [appA, [appAInstallationA]],
    [appB, [appBInstallationA]],
    [appC, [appCInstallationA]],
  ] = createTestApps(
    ["App A", { contents: "read" }, [[orgA]]],
    ["App B", { contents: "read" }, [[orgA]]],
    ["App C", { actions: "read" }, [[orgA]]],
  );

  __setApps([appA, appB, appC]);
  __setInstallations([
    [appAInstallationA, [repoA, repoB]],
    [appBInstallationA, [repoA, repoB]],
    [appCInstallationA, [repoA, repoB]],
  ]);
  __setErrors("apps.getAuthenticated", [
    undefined,
    new RequestError("<ERROR>", 999, {
      request: { method: "GET", url: "https://api.org/", headers: {} },
    }),
  ]);

  const octokitFactory = createOctokitFactory();
  const appRegistry = createAppRegistry(createRepoRegistry());
  await discoverApps(octokitFactory, appRegistry, [
    {
      appId: appA.id,
      privateKey: appA.privateKey,
      issuer: {
        enabled: true,
        roles: [],
      },
      provisioner: {
        enabled: false,
      },
    },
    {
      appId: appB.id,
      privateKey: appB.privateKey,
      issuer: {
        enabled: true,
        roles: [],
      },
      provisioner: {
        enabled: false,
      },
    },
    {
      appId: appC.id,
      privateKey: appC.privateKey,
      issuer: {
        enabled: true,
        roles: [],
      },
      provisioner: {
        enabled: false,
      },
    },
  ]);

  expect(__getOutput()).toMatchInlineSnapshot(`
    "::debug::Discovered app "App A" (app-a / 947161494)
    ::debug::App 947161494 is a token issuer with no roles
    ::debug::Discovered app 947161494 installation 4101978852 for account org-a
    ::debug::Installation 4101978852 has permissions {"contents":"read"}
    ::debug::Installation 4101978852 has access to all repos ["org-a/repo-a","org-a/repo-b"]
    ::debug::Discovered 1 installation of "App A"
    ::debug::Failed to discover app 571481606: Unexpected HTTP status 999 from GitHub API: <ERROR>
    ::error::Failed to discover app at index 2
    ::debug::Discovered app "App C" (app-c / 2072240708)
    ::debug::App 2072240708 is a token issuer with no roles
    ::debug::Discovered app 2072240708 installation 3463932654 for account org-a
    ::debug::Installation 3463932654 has permissions {"actions":"read"}
    ::debug::Installation 3463932654 has access to all repos ["org-a/repo-a","org-a/repo-b"]
    ::debug::Discovered 1 installation of "App C"
    Discovered 2 installations of 2 apps
    "
  `);
  expect(appRegistry.apps[appA.id]).toEqual({
    issuer: { enabled: true, roles: [] },
    provisioner: { enabled: false },
    app: appA,
  });
  expect(appRegistry.installations[appAInstallationA.id]).toEqual({
    installation: appAInstallationA,
    repos: [repoA, repoB],
  });
  expect(appRegistry.apps[appB.id]).toBeUndefined();
  expect(appRegistry.apps[appC.id]).toEqual({
    issuer: { enabled: true, roles: [] },
    provisioner: { enabled: false },
    app: appC,
  });
  expect(appRegistry.installations[appCInstallationA.id]).toEqual({
    installation: appCInstallationA,
    repos: [repoA, repoB],
  });
});

it("skips apps when discovery throws", async () => {
  const [[orgA, [repoA, repoB]]] = createTestInstallationAccounts([
    "Organization",
    100,
    "org-a",
    ["repo-a", "repo-b"],
  ]);
  const [
    [appA, [appAInstallationA]],
    [appB, [appBInstallationA]],
    [appC, [appCInstallationA]],
  ] = createTestApps(
    ["App A", { contents: "read" }, [[orgA]]],
    ["App B", { contents: "read" }, [[orgA]]],
    ["App C", { actions: "read" }, [[orgA]]],
  );

  __setApps([appA, appB, appC]);
  __setInstallations([
    [appAInstallationA, [repoA, repoB]],
    [appBInstallationA, [repoA, repoB]],
    [appCInstallationA, [repoA, repoB]],
  ]);
  __setErrors("apps.getAuthenticated", [undefined, new Error("<ERROR>")]);

  const octokitFactory = createOctokitFactory();
  const appRegistry = createAppRegistry(createRepoRegistry());
  await discoverApps(octokitFactory, appRegistry, [
    {
      appId: appA.id,
      privateKey: appA.privateKey,
      issuer: {
        enabled: true,
        roles: [],
      },
      provisioner: {
        enabled: false,
      },
    },
    {
      appId: appB.id,
      privateKey: appB.privateKey,
      issuer: {
        enabled: true,
        roles: [],
      },
      provisioner: {
        enabled: false,
      },
    },
    {
      appId: appC.id,
      privateKey: appC.privateKey,
      issuer: {
        enabled: true,
        roles: [],
      },
      provisioner: {
        enabled: false,
      },
    },
  ]);

  expect(__getOutput()).toMatchInlineSnapshot(`
    "::debug::Discovered app "App A" (app-a / 947161494)
    ::debug::App 947161494 is a token issuer with no roles
    ::debug::Discovered app 947161494 installation 4101978852 for account org-a
    ::debug::Installation 4101978852 has permissions {"contents":"read"}
    ::debug::Installation 4101978852 has access to all repos ["org-a/repo-a","org-a/repo-b"]
    ::debug::Discovered 1 installation of "App A"
    ::debug::Failed to discover app 571481606: <ERROR>
    ::error::Failed to discover app at index 2
    ::debug::Discovered app "App C" (app-c / 2072240708)
    ::debug::App 2072240708 is a token issuer with no roles
    ::debug::Discovered app 2072240708 installation 3463932654 for account org-a
    ::debug::Installation 3463932654 has permissions {"actions":"read"}
    ::debug::Installation 3463932654 has access to all repos ["org-a/repo-a","org-a/repo-b"]
    ::debug::Discovered 1 installation of "App C"
    Discovered 2 installations of 2 apps
    "
  `);
  expect(appRegistry.apps[appA.id]).toEqual({
    issuer: { enabled: true, roles: [] },
    provisioner: { enabled: false },
    app: appA,
  });
  expect(appRegistry.installations[appAInstallationA.id]).toEqual({
    installation: appAInstallationA,
    repos: [repoA, repoB],
  });
  expect(appRegistry.apps[appB.id]).toBeUndefined();
  expect(appRegistry.apps[appC.id]).toEqual({
    issuer: { enabled: true, roles: [] },
    provisioner: { enabled: false },
    app: appC,
  });
  expect(appRegistry.installations[appCInstallationA.id]).toEqual({
    installation: appCInstallationA,
    repos: [repoA, repoB],
  });
});

it("skips installations when discovery throws", async () => {
  const [[orgA, [repoA]], [orgB, [repoB]], [orgC, [repoC]]] =
    createTestInstallationAccounts(
      ["Organization", 100, "org-a", ["repo-a"]],
      ["Organization", 200, "org-b", ["repo-b"]],
      ["Organization", 300, "org-c", ["repo-c"]],
    );
  const [[appA, [appAInstallationA, appAInstallationB, appAInstallationC]]] =
    createTestApps([
      "App A",
      { contents: "read" },
      [
        [orgA, "selected"],
        [orgB, "selected"],
        [orgC, "selected"],
      ],
    ]);

  __setApps([appA]);
  __setInstallations([
    [appAInstallationA, [repoA]],
    [appAInstallationB, [repoB]],
    [appAInstallationC, [repoC]],
  ]);
  __setErrors("apps.listReposAccessibleToInstallation", [
    undefined,
    new Error("<ERROR>"),
  ]);

  const octokitFactory = createOctokitFactory();
  const appRegistry = createAppRegistry(createRepoRegistry());
  await discoverApps(octokitFactory, appRegistry, [
    {
      appId: appA.id,
      privateKey: appA.privateKey,
      issuer: {
        enabled: true,
        roles: [],
      },
      provisioner: {
        enabled: false,
      },
    },
  ]);

  expect(__getOutput()).toMatchInlineSnapshot(`
    "::debug::Discovered app "App A" (app-a / 947161494)
    ::debug::App 947161494 is a token issuer with no roles
    ::debug::Discovered app 947161494 installation 4101978852 for account org-a
    ::debug::Installation 4101978852 has permissions {"contents":"read"}
    ::debug::Installation 4101978852 has access to selected repos ["org-a/repo-a"]
    ::debug::Discovered app 947161494 installation 2178626359 for account org-b
    ::debug::Failed to discover installation 2178626359 for app 947161494: <ERROR>
    ::error::Failed to discover installation for app at index 0
    ::debug::Discovered app 947161494 installation 1647940866 for account org-c
    ::debug::Installation 1647940866 has permissions {"contents":"read"}
    ::debug::Installation 1647940866 has access to selected repos ["org-c/repo-c"]
    ::debug::Discovered 2 installations of "App A"
    ::debug::Failed to discover 1 installation of "App A"
    Discovered 2 installations of 1 app
    "
  `);
  expect(appRegistry.apps[appA.id]).toEqual({
    issuer: { enabled: true, roles: [] },
    provisioner: { enabled: false },
    app: appA,
  });
  expect(appRegistry.installations[appAInstallationA.id]).toEqual({
    installation: appAInstallationA,
    repos: [repoA],
  });
  expect(appRegistry.installations[appAInstallationB.id]).toBeUndefined();
  expect(appRegistry.installations[appAInstallationC.id]).toEqual({
    installation: appAInstallationC,
    repos: [repoC],
  });
});

it("skips apps when they're fully disabled", async () => {
  const [[orgA, [repoA, repoB]]] = createTestInstallationAccounts([
    "Organization",
    100,
    "org-a",
    ["repo-a", "repo-b"],
  ]);
  const [
    [appA, [appAInstallationA]],
    [appB, [appBInstallationA]],
    [appC, [appCInstallationA]],
  ] = createTestApps(
    ["App A", { contents: "read" }, [[orgA]]],
    ["App B", { contents: "read" }, [[orgA]]],
    ["App C", { actions: "read" }, [[orgA]]],
  );

  __setApps([appA, appB, appC]);
  __setInstallations([
    [appAInstallationA, [repoA, repoB]],
    [appBInstallationA, [repoA, repoB]],
    [appCInstallationA, [repoA, repoB]],
  ]);

  const octokitFactory = createOctokitFactory();
  const appRegistry = createAppRegistry(createRepoRegistry());
  await discoverApps(octokitFactory, appRegistry, [
    {
      appId: appA.id,
      privateKey: appA.privateKey,
      issuer: {
        enabled: true,
        roles: [],
      },
      provisioner: {
        enabled: false,
      },
    },
    {
      appId: appB.id,
      privateKey: appB.privateKey,
      issuer: {
        enabled: false,
        roles: [],
      },
      provisioner: {
        enabled: false,
      },
    },
    {
      appId: appC.id,
      privateKey: appC.privateKey,
      issuer: {
        enabled: true,
        roles: [],
      },
      provisioner: {
        enabled: false,
      },
    },
  ]);

  expect(__getOutput()).toMatchInlineSnapshot(`
    "::debug::Discovered app "App A" (app-a / 947161494)
    ::debug::App 947161494 is a token issuer with no roles
    ::debug::Discovered app 947161494 installation 4101978852 for account org-a
    ::debug::Installation 4101978852 has permissions {"contents":"read"}
    ::debug::Installation 4101978852 has access to all repos ["org-a/repo-a","org-a/repo-b"]
    ::debug::Discovered 1 installation of "App A"
    ::debug::Skipping discovery of disabled app 571481606
    ::debug::Discovered app "App C" (app-c / 2072240708)
    ::debug::App 2072240708 is a token issuer with no roles
    ::debug::Discovered app 2072240708 installation 3463932654 for account org-a
    ::debug::Installation 3463932654 has permissions {"actions":"read"}
    ::debug::Installation 3463932654 has access to all repos ["org-a/repo-a","org-a/repo-b"]
    ::debug::Discovered 1 installation of "App C"
    Discovered 2 installations of 3 apps
    "
  `);
  expect(appRegistry.apps[appA.id]).toEqual({
    issuer: { enabled: true, roles: [] },
    provisioner: { enabled: false },
    app: appA,
  });
  expect(appRegistry.installations[appAInstallationA.id]).toEqual({
    installation: appAInstallationA,
    repos: [repoA, repoB],
  });
  expect(appRegistry.apps[appB.id]).toBeUndefined();
  expect(appRegistry.apps[appC.id]).toEqual({
    issuer: { enabled: true, roles: [] },
    provisioner: { enabled: false },
    app: appC,
  });
  expect(appRegistry.installations[appCInstallationA.id]).toEqual({
    installation: appCInstallationA,
    repos: [repoA, repoB],
  });
});

it("warns when a provisioner installation is missing permissions", async () => {
  const [[orgA, [repoA]]] = createTestInstallationAccounts([
    "Organization",
    100,
    "org-a",
    ["repo-a"],
  ]);
  const [[appA, [appAInstallationA]]] = createTestApps([
    "App A",
    {
      ...createTestProvisionerPermissions("Organization"),
      organization_secrets: undefined,
      secrets: "read",
    },
    [[orgA]],
  ]);

  __setApps([appA]);
  __setInstallations([[appAInstallationA, [repoA]]]);

  const octokitFactory = createOctokitFactory();
  const appRegistry = createAppRegistry(createRepoRegistry());
  const result = await discoverApps(octokitFactory, appRegistry, [
    {
      appId: appA.id,
      privateKey: appA.privateKey,
      issuer: {
        enabled: false,
        roles: [],
      },
      provisioner: {
        enabled: true,
      },
    },
  ]);

  expect(result).toEqual({ installationIssueCount: 1 });
  expect(__getOutput()).toMatchInlineSnapshot(`
    "::debug::Discovered app "App A" (app-a / 947161494)
    ::debug::App 947161494 is a token provisioner
    ::debug::Discovered app 947161494 installation 4101978852 for account org-a
    ::debug::App installation 4101978852 has issues:
    ::debug::  - App: "App A" / app-a / 947161494
    ::debug::  - Installed in: org-a
    ::debug::  - Designation: provisioner
    ::debug::  - Is missing permissions:
    ::debug::    - organization_secrets: write
    ::debug::    - secrets: write
    ::debug::Installation 4101978852 has permissions {"issues":"write","actions":"read","contents":"read","secrets":"read","agent_secrets":"write","codespaces_secrets":"write","dependabot_secrets":"write","environments":"write","organization_agent_secrets":"write","organization_codespaces_secrets":"write","organization_dependabot_secrets":"write"}
    ::debug::Installation 4101978852 has access to all repos ["org-a/repo-a"]
    ::debug::Discovered 1 installation of "App A"
    Discovered 1 installation of 1 app
    ::warning::⚠️ One or more app installations are suspended or missing required permissions. Re-run with debug logging enabled for details.
    "
  `);
  expect(appRegistry.installations[appAInstallationA.id]).toEqual({
    installation: appAInstallationA,
    repos: [repoA],
  });
});

it("counts missing permissions when the installation fails to list repos", async () => {
  const [[orgA]] = createTestInstallationAccounts([
    "Organization",
    100,
    "org-a",
  ]);
  const [[appA, [appAInstallationA]]] = createTestApps([
    "App A",
    { ...createTestProvisionerPermissions("Organization"), secrets: "read" },
    [[orgA]],
  ]);

  __setApps([appA]);
  __setInstallations([[appAInstallationA, []]]);
  __setErrors("apps.listReposAccessibleToInstallation", [new Error("<ERROR>")]);

  const octokitFactory = createOctokitFactory();
  const appRegistry = createAppRegistry(createRepoRegistry());
  const result = await discoverApps(octokitFactory, appRegistry, [
    {
      appId: appA.id,
      privateKey: appA.privateKey,
      issuer: {
        enabled: false,
        roles: [],
      },
      provisioner: {
        enabled: true,
      },
    },
  ]);

  expect(result).toEqual({ installationIssueCount: 1 });
  expect(__getOutput()).toMatchInlineSnapshot(`
    "::debug::Discovered app "App A" (app-a / 947161494)
    ::debug::App 947161494 is a token provisioner
    ::debug::Discovered app 947161494 installation 4101978852 for account org-a
    ::debug::App installation 4101978852 has issues:
    ::debug::  - App: "App A" / app-a / 947161494
    ::debug::  - Installed in: org-a
    ::debug::  - Designation: provisioner
    ::debug::  - Is missing permissions:
    ::debug::    - secrets: write
    ::debug::Failed to discover installation 4101978852 for app 947161494: <ERROR>
    ::error::Failed to discover installation for app at index 0
    ::debug::Discovered 0 installations of "App A"
    ::debug::Failed to discover 1 installation of "App A"
    Discovered 0 installations of 1 app
    ::warning::⚠️ One or more app installations are suspended or missing required permissions. Re-run with debug logging enabled for details.
    "
  `);
  expect(appRegistry.installations[appAInstallationA.id]).toBeUndefined();
});

it("warns when an issuer installation is suspended", async () => {
  const [[orgA]] = createTestInstallationAccounts([
    "Organization",
    100,
    "org-a",
  ]);
  const [[appA, [appAInstallationA]]] = createTestApps([
    "App A",
    { members: "read" },
    [[orgA]],
  ]);
  const suspended = {
    ...appAInstallationA,
    suspended_at: "2001-02-03T04:05:06Z",
    suspended_by: { ...orgA, login: "octocat" },
  };

  __setApps([appA]);
  __setInstallations([[suspended, []]]);
  __setErrors("apps.listReposAccessibleToInstallation", [new Error("<ERROR>")]);

  const octokitFactory = createOctokitFactory();
  const appRegistry = createAppRegistry(createRepoRegistry());
  const result = await discoverApps(octokitFactory, appRegistry, [
    {
      appId: appA.id,
      privateKey: appA.privateKey,
      issuer: {
        enabled: true,
        roles: [],
      },
      provisioner: {
        enabled: false,
      },
    },
  ]);

  expect(result).toEqual({ installationIssueCount: 1 });
  expect(__getOutput()).toMatchInlineSnapshot(`
    "::debug::Discovered app "App A" (app-a / 947161494)
    ::debug::App 947161494 is a token issuer with no roles
    ::debug::Discovered app 947161494 installation 4101978852 for account org-a
    ::debug::App installation 4101978852 has issues:
    ::debug::  - App: "App A" / app-a / 947161494
    ::debug::  - Installed in: org-a
    ::debug::  - Designation: issuer
    ::debug::  - Was suspended at 2001-02-03T04:05:06Z by octocat
    ::debug::Discovered 0 installations of "App A"
    Discovered 0 installations of 1 app
    ::warning::⚠️ One or more app installations are suspended or missing required permissions. Re-run with debug logging enabled for details.
    "
  `);
  expect(appRegistry.apps[appA.id]).toBeDefined();
  expect(appRegistry.installations[appAInstallationA.id]).toBeUndefined();
});

it("reports suspension and missing permissions together", async () => {
  const [[orgA]] = createTestInstallationAccounts([
    "Organization",
    100,
    "org-a",
  ]);
  const [[appA, [appAInstallationA]]] = createTestApps([
    "App A",
    createTestProvisionerPermissions("User"),
    [[orgA]],
  ]);
  const suspended = {
    ...appAInstallationA,
    suspended_at: "2001-02-03T04:05:06Z",
    suspended_by: null,
  };

  __setApps([appA]);
  __setInstallations([[suspended, []]]);

  const octokitFactory = createOctokitFactory();
  const appRegistry = createAppRegistry(createRepoRegistry());
  const result = await discoverApps(octokitFactory, appRegistry, [
    {
      appId: appA.id,
      privateKey: appA.privateKey,
      issuer: {
        enabled: true,
        roles: [],
      },
      provisioner: {
        enabled: true,
      },
    },
  ]);

  expect(result).toEqual({ installationIssueCount: 1 });
  expect(__getOutput()).toMatchInlineSnapshot(`
    "::debug::Discovered app "App A" (app-a / 947161494)
    ::debug::App 947161494 is a token issuer with no roles
    ::debug::App 947161494 is a token provisioner
    ::debug::Discovered app 947161494 installation 4101978852 for account org-a
    ::debug::App installation 4101978852 has issues:
    ::debug::  - App: "App A" / app-a / 947161494
    ::debug::  - Installed in: org-a
    ::debug::  - Designation: issuer, provisioner
    ::debug::  - Was suspended at 2001-02-03T04:05:06Z
    ::debug::  - Is missing permissions:
    ::debug::    - organization_agent_secrets: write
    ::debug::    - organization_codespaces_secrets: write
    ::debug::    - organization_dependabot_secrets: write
    ::debug::    - organization_secrets: write
    ::debug::Discovered 0 installations of "App A"
    Discovered 0 installations of 1 app
    ::warning::⚠️ One or more app installations are suspended or missing required permissions. Re-run with debug logging enabled for details.
    "
  `);
  expect(appRegistry.installations[appAInstallationA.id]).toBeUndefined();
});

it("does not expect organization permissions for user installations", async () => {
  const [[userA, [repoA]]] = createTestInstallationAccounts([
    "User",
    100,
    "user-a",
    ["repo-a"],
  ]);
  const [[appA, [appAInstallationA]]] = createTestApps([
    "App A",
    createTestProvisionerPermissions("User"),
    [[userA]],
  ]);

  __setApps([appA]);
  __setInstallations([[appAInstallationA, [repoA]]]);

  const octokitFactory = createOctokitFactory();
  const appRegistry = createAppRegistry(createRepoRegistry());
  const result = await discoverApps(octokitFactory, appRegistry, [
    {
      appId: appA.id,
      privateKey: appA.privateKey,
      issuer: {
        enabled: false,
        roles: [],
      },
      provisioner: {
        enabled: true,
      },
    },
  ]);

  expect(result).toEqual({ installationIssueCount: 0 });
  expect(__getOutput()).not.toContain("::warning::");
  expect(appRegistry.installations[appAInstallationA.id]).toEqual({
    installation: appAInstallationA,
    repos: [repoA],
  });
});

it("treats unknown installation target types as repository scope", async () => {
  const [[userA]] = createTestInstallationAccounts(["User", 100, "user-a"]);
  const [[appA, [appAInstallationA]]] = createTestApps([
    "App A",
    createTestProvisionerPermissions("User"),
    [[userA]],
  ]);
  const installation = { ...appAInstallationA, target_type: "Enterprise" };

  __setApps([appA]);
  __setInstallations([[installation, []]]);

  const octokitFactory = createOctokitFactory();
  const appRegistry = createAppRegistry(createRepoRegistry());
  const result = await discoverApps(octokitFactory, appRegistry, [
    {
      appId: appA.id,
      privateKey: appA.privateKey,
      issuer: {
        enabled: false,
        roles: [],
      },
      provisioner: {
        enabled: true,
      },
    },
  ]);

  expect(result).toEqual({ installationIssueCount: 0 });
  expect(__getOutput()).not.toContain("::warning::");
  expect(appRegistry.installations[appAInstallationA.id]).toEqual({
    installation,
    repos: [],
  });
});

it("warns once for multiple installations with issues", async () => {
  const [[orgA], [orgB]] = createTestInstallationAccounts(
    ["Organization", 100, "org-a"],
    ["Organization", 200, "org-b"],
  );
  const [[appA, [appAInstallationA, appAInstallationB]]] = createTestApps([
    "App A",
    {
      ...createTestProvisionerPermissions("Organization"),
      secrets: "read",
    },
    [[orgA], [orgB]],
  ]);
  const suspended = {
    ...appAInstallationB,
    suspended_at: "2001-02-03T04:05:06Z",
    suspended_by: null,
  };

  __setApps([appA]);
  __setInstallations([
    [appAInstallationA, []],
    [suspended, []],
  ]);

  const octokitFactory = createOctokitFactory();
  const appRegistry = createAppRegistry(createRepoRegistry());
  const result = await discoverApps(octokitFactory, appRegistry, [
    {
      appId: appA.id,
      privateKey: appA.privateKey,
      issuer: {
        enabled: false,
        roles: [],
      },
      provisioner: {
        enabled: true,
      },
    },
  ]);

  expect(result).toEqual({ installationIssueCount: 2 });

  const output = __getOutput();

  expect(output.match(/::warning::/g)).toHaveLength(1);
  expect(output).toContain(
    `App installation ${appAInstallationA.id} has issues:`,
  );
  expect(output).toContain(
    `App installation ${appAInstallationB.id} has issues:`,
  );
  expect(appRegistry.installations[appAInstallationA.id]).toBeDefined();
  expect(appRegistry.installations[appAInstallationB.id]).toBeUndefined();
});
