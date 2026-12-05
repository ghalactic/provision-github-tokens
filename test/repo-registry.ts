import { createRepoRegistry, type RepoRegistry } from "../src/repo-registry.js";
import type { CustomProperties } from "../src/type/custom-properties.js";
import type { Visibility } from "../src/type/visibility.js";
import { createTestRepo } from "./github-api.js";

export function createTestRepoRegistry(
  ...repos: [
    account: string,
    repo: string,
    visibility?: Visibility,
    customProperties?: CustomProperties,
  ][]
): RepoRegistry {
  const registry = createRepoRegistry();

  for (const [
    account,
    repo,
    visibility = "private",
    customProperties,
  ] of repos) {
    registry.register(
      createTestRepo(account, repo, visibility, customProperties),
    );
  }

  return registry;
}
