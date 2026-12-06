import type {
  AccountSecretVisibility,
  GitHubAccountProvisionRequestTarget,
  GitHubEnvironmentProvisionRequestTarget,
  GitHubRepoProvisionRequestTarget,
  ProvisionRequest,
} from "../src/provision-request.js";
import type { CustomProperties } from "../src/type/custom-properties.js";
import type { Visibility } from "../src/type/visibility.js";
import { createTestSecretDec, createTestTokenDec } from "./declaration.js";

export function createTestProvisionRequest(
  result: Partial<ProvisionRequest> = {},
): ProvisionRequest {
  return {
    requester: { account: "account-a", repo: "repo-a" },
    tokenDec: createTestTokenDec(),
    tokenDecIsRegistered: true,
    secretDec: createTestSecretDec(),
    name: "SECRET_A",
    to: [
      createTestAccountProvisionRequestTarget(
        "actions",
        "account-a",
        "private",
      ),
    ],
    unresolvedPatterns: [],
    ...result,
  };
}

export function createTestAccountProvisionRequestTarget(
  type: "actions" | "agents" | "codespaces" | "dependabot",
  account: string,
  visibility: AccountSecretVisibility,
): GitHubAccountProvisionRequestTarget {
  return { platform: "github", type, target: { account }, visibility };
}

export function createTestRepoProvisionRequestTarget(
  type: "actions" | "agents" | "codespaces" | "dependabot",
  account: string,
  repo: string,
  visibility: Visibility,
  customProperties: CustomProperties = {},
): GitHubRepoProvisionRequestTarget {
  return {
    platform: "github",
    type,
    target: { account, repo },
    visibility,
    customProperties,
  };
}

export function createTestEnvironmentProvisionRequestTarget(
  account: string,
  repo: string,
  environment: string,
  visibility: Visibility,
  customProperties: CustomProperties = {},
): GitHubEnvironmentProvisionRequestTarget {
  return {
    platform: "github",
    type: "environment",
    target: { account, repo, environment },
    visibility,
    customProperties,
  };
}
