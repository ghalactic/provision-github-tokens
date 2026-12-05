import {
  isSufficientAccess,
  isWriteAccess,
  maxAccess,
} from "./access-level.js";
import { isCustomPropertiesMatch } from "./custom-properties.js";
import { createGitHubPattern } from "./github-pattern.js";
import {
  accountOrRepoRefToString,
  createRepoRef,
  repoRefToString,
  type AccountOrRepoReference,
} from "./github-reference.js";
import { createNamePattern } from "./name-pattern.js";
import { anyPatternMatches, type Pattern } from "./pattern.js";
import { isEmptyPermissions, isSufficientPermissions } from "./permissions.js";
import type { RepoRegistry } from "./repo-registry.js";
import { type TokenRequest } from "./token-request.js";
import type { CustomPropertyCriteria } from "./type/custom-properties.js";
import type {
  PermissionsRule,
  PermissionsRuleResourceCriteria,
} from "./type/permissions-rule.js";
import type { PermissionAccess, Permissions } from "./type/permissions.js";
import type { ProviderPermissionsConfig } from "./type/provider-config.js";
import type {
  TokenAuthResourceResultRuleResult,
  TokenAuthResult,
  TokenAuthSelectedRepoResult,
} from "./type/token-auth-result.js";
import type { Visibility } from "./type/visibility.js";
import { isVisibilityWithin } from "./visibility.js";

export type TokenAuthorizer = {
  authorizeToken: (request: TokenRequest) => TokenAuthResult;
  listResults: () => TokenAuthResult[];
};

export function createTokenAuthorizer(
  repoRegistry: RepoRegistry,
  config: ProviderPermissionsConfig,
): TokenAuthorizer {
  const [resourcePatterns, consumerPatterns, permissionPatterns] =
    patternsForRules(config.rules);
  const results = new Map<TokenRequest, TokenAuthResult>();

  return {
    authorizeToken(request) {
      const existing = results.get(request);

      if (existing) return existing;

      if (isEmptyPermissions(request.tokenDec.permissions)) {
        throw new Error("No permissions requested");
      }

      let result: TokenAuthResult;

      if (request.tokenDec.repos === "all") {
        result = authorizeAllRepos(request);
      } else if (request.tokenDec.repos.length < 1) {
        result = authorizeNoRepos(request);
      } else {
        result = authorizeSelectedRepos(request);
      }

      results.set(request, result);

      return result;
    },

    listResults() {
      return Array.from(results.values());
    },
  };

  function authorizeAllRepos(request: TokenRequest): TokenAuthResult {
    const rules = rulesForConsumer(request.consumer);
    let isSufficient = false;

    const ruleResults: TokenAuthResourceResultRuleResult[] = [];
    const have: Permissions = {};

    for (const i of rules) {
      const rule = config.rules[i];
      let isRelevant = false;

      for (let j = 0; j < rule.resources.length; ++j) {
        isRelevant =
          rule.resources[j].allRepos &&
          anyPatternMatches(
            resourcePatterns[i][j].accounts,
            request.tokenDec.account,
          );

        if (isRelevant) break;
      }

      if (!isRelevant) continue;

      updatePermissions(
        have,
        permissionPatterns[i],
        request.tokenDec.permissions,
      );

      // Token is allowed if last rule is allowed
      isSufficient = isSufficientPermissions(
        have,
        request.tokenDec.permissions,
      );

      ruleResults.push({
        index: i,
        rule,
        have: structuredClone(have),
        isSufficient,
      });
    }

    const maxWant = maxAccess(request.tokenDec.permissions);
    const isWrite = isWriteAccess(maxWant);
    const isMissingRole = isWrite && !request.tokenDec.as;
    const isAllowed = isSufficient && !isMissingRole;

    return {
      request,
      type: "ALL_REPOS",
      rules: ruleResults,
      have,
      maxWant,
      isSufficient,
      isMissingRole,
      isAllowed,
    };
  }

  function authorizeNoRepos(request: TokenRequest): TokenAuthResult {
    const rules = rulesForConsumer(request.consumer);
    let isSufficient = false;

    const ruleResults: TokenAuthResourceResultRuleResult[] = [];
    const have: Permissions = {};

    for (const i of rules) {
      const rule = config.rules[i];
      let isRelevant = false;

      for (let j = 0; j < rule.resources.length; ++j) {
        isRelevant =
          rule.resources[j].noRepos &&
          anyPatternMatches(
            resourcePatterns[i][j].accounts,
            request.tokenDec.account,
          );

        if (isRelevant) break;
      }

      if (!isRelevant) continue;

      updatePermissions(
        have,
        permissionPatterns[i],
        request.tokenDec.permissions,
      );

      // Token is allowed if last rule is allowed
      isSufficient = isSufficientPermissions(
        have,
        request.tokenDec.permissions,
      );

      ruleResults.push({
        index: i,
        rule,
        have: structuredClone(have),
        isSufficient,
      });
    }

    const maxWant = maxAccess(request.tokenDec.permissions);
    const isWrite = isWriteAccess(maxWant);
    const isMissingRole = isWrite && !request.tokenDec.as;
    const isAllowed = isSufficient && !isMissingRole;

    return {
      request,
      type: "NO_REPOS",
      rules: ruleResults,
      have,
      maxWant,
      isSufficient,
      isMissingRole,
      isAllowed,
    };
  }

  function authorizeSelectedRepos(request: TokenRequest): TokenAuthResult {
    const rules = rulesForConsumer(request.consumer);
    let isSufficient = true;

    const resourceResults: Record<string, TokenAuthSelectedRepoResult> = {};

    for (const reqRepo of request.repos) {
      const ref = createRepoRef(request.tokenDec.account, reqRepo);
      const reqResource = repoRefToString(ref);
      const repo = repoRegistry.find(ref);
      const targetVisibility = repo.visibility;
      const ruleResults: TokenAuthResourceResultRuleResult[] = [];
      const have: Permissions = {};
      let isResourceSufficient = false;

      for (const i of rules) {
        const rule = config.rules[i];
        let isRelevant = false;

        for (let j = 0; j < rule.resources.length; ++j) {
          const {
            accounts,
            repos,
            visibility,
            customProperties: customPropertyCriteria,
          } = resourcePatterns[i][j];
          isRelevant =
            anyPatternMatches(accounts, request.tokenDec.account) &&
            anyPatternMatches(repos, reqRepo) &&
            isVisibilityWithin(targetVisibility, visibility) &&
            (customPropertyCriteria == null ||
              isCustomPropertiesMatch(
                customPropertyCriteria,
                repo.custom_properties ?? {},
              ));

          if (isRelevant) break;
        }

        if (!isRelevant) continue;

        updatePermissions(
          have,
          permissionPatterns[i],
          request.tokenDec.permissions,
        );

        // Resource is allowed if last rule is allowed
        isResourceSufficient = isSufficientPermissions(
          have,
          request.tokenDec.permissions,
        );

        ruleResults.push({
          index: i,
          rule,
          have: structuredClone(have),
          isSufficient: isResourceSufficient,
        });
      }

      // Token is allowed if all resources are allowed
      isSufficient &&= isResourceSufficient;
      resourceResults[reqResource] = {
        rules: ruleResults,
        have,
        isSufficient: isResourceSufficient,
        visibility: targetVisibility,
        customProperties: repo.custom_properties ?? {},
      };
    }

    const maxWant = maxAccess(request.tokenDec.permissions);
    const isWrite = isWriteAccess(maxWant);
    const isMissingRole = isWrite && !request.tokenDec.as;
    const isMatched = request.repos.length > 0;
    const isAllowed = isSufficient && !isMissingRole && isMatched;

    return {
      request,
      type: "SELECTED_REPOS",
      results: resourceResults,
      maxWant,
      isSufficient,
      isMissingRole,
      isMatched,
      isAllowed,
    };
  }

  function patternsForRules(
    rules: PermissionsRule[],
  ): [
    Record<number, ResourceCriteriaPatterns[]>,
    Record<number, Pattern[]>,
    Record<number, PermissionPatterns>,
  ] {
    const resourcePatterns: Record<number, ResourceCriteriaPatterns[]> = {};
    const consumerPatterns: Record<number, Pattern[]> = {};
    const permPatterns: Record<number, PermissionPatterns> = {};

    for (let i = 0; i < rules.length; ++i) {
      [resourcePatterns[i], consumerPatterns[i], permPatterns[i]] =
        patternsForRule(rules[i]);
    }

    return [resourcePatterns, consumerPatterns, permPatterns];
  }

  function patternsForRule(
    rule: PermissionsRule,
  ): [
    resourcePatterns: ResourceCriteriaPatterns[],
    consumerPatterns: Pattern[],
    permissionPatterns: PermissionPatterns,
  ] {
    const resourcePatterns: ResourceCriteriaPatterns[] = [];
    const consumerPatterns: Pattern[] = [];
    const permissionPatterns: PermissionPatterns = {
      literals: [],
      patterns: [],
    };

    for (const criteria of rule.resources) {
      resourcePatterns.push(patternsForResourceCriteria(criteria));
    }
    for (const consumer of rule.consumers) {
      consumerPatterns.push(createGitHubPattern(consumer));
    }
    for (const [name, access] of Object.entries(rule.permissions)) {
      if (access == null) continue;
      const pattern = createNamePattern(name);
      if (pattern.isLiteral) {
        permissionPatterns.literals.push([pattern, access]);
      } else {
        permissionPatterns.patterns.push([pattern, access]);
      }
    }

    return [resourcePatterns, consumerPatterns, permissionPatterns];
  }

  function patternsForResourceCriteria(
    criteria: PermissionsRuleResourceCriteria,
  ): ResourceCriteriaPatterns {
    const accounts: Pattern[] = [];
    const repos: Pattern[] = [];

    for (const pattern of criteria.accounts) {
      accounts.push(createNamePattern(pattern));
    }
    for (const pattern of criteria.selectedRepos?.repos ?? []) {
      repos.push(createNamePattern(pattern));
    }

    return {
      accounts,
      repos,
      visibility: criteria.selectedRepos?.visibility ?? "private",
      customProperties: criteria.selectedRepos?.customProperties,
    };
  }

  function rulesForConsumer(consumer: AccountOrRepoReference): number[] {
    const consumerName = accountOrRepoRefToString(consumer);
    const indices: number[] = [];

    for (let i = 0; i < config.rules.length; ++i) {
      if (anyPatternMatches(consumerPatterns[i], consumerName)) {
        indices.push(i);
      }
    }

    return indices;
  }

  function updatePermissions(
    have: Permissions,
    permPatterns: PermissionPatterns,
    want: Permissions,
  ): void {
    Object.assign(have, resolvePermissions(permPatterns, want));

    for (const [permission, access = "none"] of Object.entries(have)) {
      if (access === "none") delete have[permission];
    }
  }

  function resolvePermissions(
    permPatterns: PermissionPatterns,
    want: Permissions,
  ): Permissions {
    const resolved: Permissions = {};

    for (const permission of Object.keys(want)) {
      // Tier 1: min of all matching patterns
      let minPatternAccess: PermissionAccess | undefined;

      for (const [pattern, access] of permPatterns.patterns) {
        if (!pattern.test(permission)) continue;

        if (
          minPatternAccess == null ||
          isSufficientAccess(minPatternAccess, access)
        ) {
          minPatternAccess = access;
        }
      }

      // Tier 2: literal unconditionally overrides
      let literalAccess: PermissionAccess | undefined;

      for (const [pattern, access] of permPatterns.literals) {
        if (pattern.test(permission)) literalAccess = access;
      }

      const finalAccess = literalAccess ?? minPatternAccess;
      if (finalAccess != null) resolved[permission] = finalAccess;
    }

    return resolved;
  }
}

type ResourceCriteriaPatterns = {
  accounts: Pattern[];
  repos: Pattern[];
  visibility: Visibility;
  customProperties: CustomPropertyCriteria | undefined;
};

type PermissionPatterns = {
  literals: [Pattern, PermissionAccess][];
  patterns: [Pattern, PermissionAccess][];
};
