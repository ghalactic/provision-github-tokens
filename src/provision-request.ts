import type { AppRegistry } from "./app-registry.js";
import type { EnvironmentResolver } from "./environment-resolver.js";
import { createGitHubPattern } from "./github-pattern.js";
import {
  createEnvRef,
  createRepoRef,
  isEnvRef,
  isRepoRef,
  repoRefFromName,
  repoRefToString,
  type AccountReference,
  type EnvironmentReference,
  type RepoReference,
} from "./github-reference.js";
import { createNamePattern } from "./name-pattern.js";
import type { Pattern } from "./pattern.js";
import type { RepoRegistry } from "./repo-registry.js";
import type { TokenDeclarationRegistry } from "./token-declaration-registry.js";
import type { TokenDeclaration } from "./token-declaration.js";
import type { CustomProperties } from "./type/custom-properties.js";
import type {
  SecretDeclaration,
  SecretDeclarationGitHubAccountSecretTypes,
  SecretDeclarationGitHubAccountSecretVisibility,
  SecretDeclarationGitHubRepoSecretTypes,
} from "./type/secret-declaration.js";
import type { Visibility } from "./type/visibility.js";

const SECRET_TYPES = ["actions", "agents", "codespaces", "dependabot"] as const;

export type AccountOrRepoSecretType = (typeof SECRET_TYPES)[number];

export type ProvisionRequest = {
  requester: RepoReference;
  tokenDec: TokenDeclaration | undefined;
  tokenDecIsRegistered: boolean;
  secretDec: SecretDeclaration;
  name: string;
  to: ProvisionRequestTarget[];
  unresolvedPatterns: UnresolvedPattern[];
};

export type UnresolvedPattern =
  | (UnresolvedPatternBase & { scope: "repo" })
  | (UnresolvedPatternBase & { scope: "account" })
  | (UnresolvedPatternBase & {
      scope: "selectedRepo";
      account: string;
      secretTypes: AccountOrRepoSecretType[];
    })
  | (UnresolvedPatternBase & {
      scope: "environment";
      repo: RepoReference;
    })
  | (UnresolvedPatternBase & {
      scope: "tokenRepo";
      token: string;
      account: string;
    });

type UnresolvedPatternBase = {
  pattern: Pattern;
  isConfigIssue: boolean;
};

export type ProvisionRequestTarget =
  | GitHubAccountProvisionRequestTarget
  | GitHubRepoProvisionRequestTarget
  | GitHubEnvironmentProvisionRequestTarget;

export type AccountSecretSelectedRepo = {
  ref: RepoReference;
  id: number;
  visibility: Visibility;
  customProperties: CustomProperties;
};

export type AccountSecretSelectedRepos = {
  patterns: string[];
  repos: AccountSecretSelectedRepo[];
};

export type AccountSecretVisibility =
  | "all"
  | "private"
  | AccountSecretSelectedRepos;

export type GitHubAccountProvisionRequestTarget = {
  platform: "github";
  type: AccountOrRepoSecretType;
  target: AccountReference;
  visibility: AccountSecretVisibility;
};

export type GitHubRepoProvisionRequestTarget = {
  platform: "github";
  type: AccountOrRepoSecretType;
  target: RepoReference;
  visibility: Visibility;
  customProperties: CustomProperties;
};

export type GitHubEnvironmentProvisionRequestTarget = {
  platform: "github";
  type: "environment";
  target: EnvironmentReference;
  visibility: Visibility;
  customProperties: CustomProperties;
};

export function isRepoProvisionRequestTarget(
  target: ProvisionRequestTarget,
): target is
  | GitHubRepoProvisionRequestTarget
  | GitHubEnvironmentProvisionRequestTarget {
  return isRepoRef(target.target);
}

export function isEnvironmentProvisionRequestTarget(
  target: ProvisionRequestTarget,
): target is GitHubEnvironmentProvisionRequestTarget {
  return isEnvRef(target.target);
}

export type ProvisionRequestFactory = (
  requester: RepoReference,
  name: string,
  secretDec: SecretDeclaration,
) => Promise<ProvisionRequest>;

export function createProvisionRequestFactory(
  declarationRegistry: TokenDeclarationRegistry,
  appRegistry: AppRegistry,
  repoRegistry: RepoRegistry,
  environmentResolver: EnvironmentResolver,
): ProvisionRequestFactory {
  const tokenRepoRecords = new Map<string, UnresolvedPattern[]>();

  return async (requester, name, secretDec) => {
    const [tokenDec, tokenDecIsRegistered] =
      declarationRegistry.findDeclarationForRequester(
        requester,
        secretDec.token,
      );

    const accountRecords: UnresolvedPattern[] = [];
    const repoRecords: UnresolvedPattern[] = [];
    const selectedRecords = new Map<
      string,
      Extract<UnresolvedPattern, { scope: "selectedRepo" }>
    >();
    const environmentRecords = new Map<
      string,
      Extract<UnresolvedPattern, { scope: "environment" }>
    >();

    const typesByAccount: Record<
      string,
      SecretDeclarationGitHubAccountSecretTypes
    > = {};

    for (const accountPattern in secretDec.github.accounts) {
      const pattern = createNamePattern(accountPattern);
      const accounts = appRegistry.resolveProvisionerAccounts([pattern]);
      const patternTypes = secretDec.github.accounts[accountPattern];

      if (accounts.length < 1) {
        if (declaresAccountTargets(patternTypes)) {
          accountRecords.push({
            scope: "account",
            pattern,
            isConfigIssue: pattern.isLiteral,
          });
        }

        continue;
      }

      for (const account of accounts) {
        combineAccountTypes((typesByAccount[account] ??= {}), patternTypes);
        recordSelectedMisses(account, patternTypes);
      }
    }

    // Self-account types take precedence over pattern-matched types
    overrideAccountTypes(
      (typesByAccount[requester.account] ??= {}),
      secretDec.github.account,
    );
    recordSelectedMisses(requester.account, secretDec.github.account);

    const typesByRepo: Record<string, SecretDeclarationGitHubRepoSecretTypes> =
      {};

    for (const repoPattern in secretDec.github.repos) {
      const pattern = createGitHubPattern(repoPattern);
      const repos = appRegistry
        .resolveProvisionerRepos([pattern])
        .map(repoRefFromName);
      const patternTypes = secretDec.github.repos[repoPattern];

      if (repos.length < 1) {
        if (declaresRepoTargets(patternTypes)) {
          repoRecords.push({
            scope: "repo",
            pattern,
            isConfigIssue: pattern.isLiteral,
          });
        }

        continue;
      }

      const envPatterns: Pattern[] = [];
      for (const environment of patternTypes.environments) {
        envPatterns.push(createNamePattern(environment));
      }

      const envMatched: boolean[] = [];
      for (let i = 0; i < envPatterns.length; ++i) envMatched.push(false);

      const envMisses: { repo: RepoReference; index: number }[] = [];

      for (const repo of repos) {
        const repoName = repoRefToString(repo);

        let types = typesByRepo[repoName];
        const isFirstRepo = !types;
        typesByRepo[repoName] = types ??= { environments: [] };

        combineRepoTypes(types, patternTypes);

        const envs =
          envPatterns.length > 0
            ? await environmentResolver.resolveEnvironments(repo, envPatterns)
            : [];

        if (isFirstRepo) {
          types.environments = envs;
        } else {
          // The environments are the intersection of all matching patterns. In
          // other words, if one pattern has an environment and another doesn't,
          // the environment isn't included.
          types.environments = types.environments.filter((env) =>
            envs.includes(env),
          );
        }

        for (let i = 0; i < envPatterns.length; ++i) {
          const matches = await environmentResolver.resolveEnvironments(repo, [
            envPatterns[i],
          ]);

          if (matches.length > 0) {
            envMatched[i] = true;
          } else {
            envMisses.push({ repo, index: i });
          }
        }
      }

      for (const { repo, index } of envMisses) {
        addEnvironmentRecord(
          repo,
          envPatterns[index],
          envPatterns[index].isLiteral && !envMatched[index],
        );
      }
    }

    const selfRepoTypes = (typesByRepo[repoRefToString(requester)] ??= {
      environments: [],
    });

    // Self-repo types take precedence over pattern-matched types
    overrideRepoTypes(selfRepoTypes, secretDec.github.repo);

    // Self-repo environments add to any pattern-matched environments
    if (secretDec.github.repo.environments.length > 0) {
      const envPatterns: Pattern[] = [];
      for (const environment of secretDec.github.repo.environments) {
        envPatterns.push(createNamePattern(environment));
      }

      const envs = await environmentResolver.resolveEnvironments(
        requester,
        envPatterns,
      );

      selfRepoTypes.environments.push(
        ...envs.filter((env) => !selfRepoTypes.environments.includes(env)),
      );

      for (const pattern of envPatterns) {
        const matches = await environmentResolver.resolveEnvironments(
          requester,
          [pattern],
        );

        if (matches.length < 1) {
          addEnvironmentRecord(requester, pattern, pattern.isLiteral);
        }
      }
    }

    const platform = "github";
    const targets: ProvisionRequestTarget[] = [];

    for (const account in typesByAccount) {
      const types = typesByAccount[account];

      for (const type of SECRET_TYPES) {
        const setting = types[type];
        if (setting == null || setting === false) continue;

        targets.push(createAccountTarget(platform, type, account, setting));
      }
    }

    for (const repoName in typesByRepo) {
      const types = typesByRepo[repoName];
      const ref = repoRefFromName(repoName);
      const registered = repoRegistry.find(ref);
      const { visibility, custom_properties: customProperties = {} } =
        registered;

      for (const type of SECRET_TYPES) {
        if (types[type]) {
          targets.push({
            platform,
            type,
            target: ref,
            visibility,
            customProperties,
          });
        }
      }

      for (const env of types.environments) {
        targets.push({
          platform,
          type: "environment",
          target: createEnvRef(ref.account, ref.repo, env),
          visibility,
          customProperties,
        });
      }
    }

    const unresolvedPatterns: UnresolvedPattern[] = [
      ...accountRecords,
      ...repoRecords,
    ];

    for (const record of selectedRecords.values()) {
      unresolvedPatterns.push(record);
    }

    for (const record of environmentRecords.values()) {
      unresolvedPatterns.push(record);
    }

    if (tokenDec != null) {
      unresolvedPatterns.push(
        ...tokenRepoUnresolvedPatterns(tokenDec, secretDec.token),
      );
    }

    return {
      requester,
      name,
      secretDec,
      tokenDec,
      tokenDecIsRegistered,
      to: targets,
      unresolvedPatterns,
    };

    function addEnvironmentRecord(
      repo: RepoReference,
      pattern: Pattern,
      isConfigIssue: boolean,
    ): void {
      const key = `${repoRefToString(repo)}\0${pattern.toString()}`;
      const existing = environmentRecords.get(key);

      if (existing) {
        existing.isConfigIssue ||= isConfigIssue;

        return;
      }

      environmentRecords.set(key, {
        scope: "environment",
        repo,
        pattern,
        isConfigIssue,
      });
    }

    function recordSelectedMisses(
      account: string,
      types: SecretDeclarationGitHubAccountSecretTypes,
    ): void {
      for (const type of SECRET_TYPES) {
        const setting = types[type];
        if (setting == null || setting === false) continue;
        if (setting === "all" || setting === "private") continue;

        for (const repoPattern of setting) {
          const githubPattern = createGitHubPattern(
            `${account}/${repoPattern}`,
          );
          const matched = appRegistry.resolveProvisionerRepos([githubPattern]);

          if (matched.length < 1) {
            addSelectedRecord(account, createNamePattern(repoPattern), type);
          }
        }
      }
    }

    function addSelectedRecord(
      account: string,
      pattern: Pattern,
      type: AccountOrRepoSecretType,
    ): void {
      const key = `${account}\0${pattern.toString()}`;
      const existing = selectedRecords.get(key);

      if (existing) {
        if (existing.secretTypes.includes(type)) return;

        const types: AccountOrRepoSecretType[] = [];
        for (const candidate of SECRET_TYPES) {
          if (candidate === type || existing.secretTypes.includes(candidate)) {
            types.push(candidate);
          }
        }
        existing.secretTypes = types;

        return;
      }

      selectedRecords.set(key, {
        scope: "selectedRepo",
        account,
        pattern,
        secretTypes: [type],
        isConfigIssue: pattern.isLiteral,
      });
    }

    function createAccountTarget(
      platform: "github",
      type: AccountOrRepoSecretType,
      account: string,
      setting: SecretDeclarationGitHubAccountSecretVisibility,
    ): GitHubAccountProvisionRequestTarget {
      if (setting === "all" || setting === "private") {
        return { platform, type, target: { account }, visibility: setting };
      }

      const githubPatterns: Pattern[] = [];
      for (const repoPattern of setting) {
        githubPatterns.push(createGitHubPattern(`${account}/${repoPattern}`));
      }

      const repos = appRegistry.resolveProvisionerRepos(githubPatterns);

      const selectedRepos: AccountSecretSelectedRepo[] = [];
      for (const repo of repos) {
        const ref = repoRefFromName(repo);
        const info = repoRegistry.find(ref);
        selectedRepos.push({
          ref,
          id: Number(info.id),
          visibility: info.visibility,
          customProperties: info.custom_properties ?? {},
        });
      }

      return {
        platform,
        type,
        target: { account },
        visibility: { patterns: [...setting], repos: selectedRepos },
      };
    }
  };

  function tokenRepoUnresolvedPatterns(
    tokenDec: TokenDeclaration,
    tokenRef: string,
  ): UnresolvedPattern[] {
    const cached = tokenRepoRecords.get(tokenRef);
    if (cached) return cached;

    const records: UnresolvedPattern[] = [];
    const seen = new Set<string>();

    if (tokenDec.repos !== "all") {
      for (const repoPattern of tokenDec.repos) {
        if (seen.has(repoPattern)) continue;
        seen.add(repoPattern);

        const pattern = createNamePattern(repoPattern);
        const ref = createRepoRef(tokenDec.account, repoPattern);
        const repos = appRegistry.resolveIssuerRepos([
          createGitHubPattern(repoRefToString(ref)),
        ]);

        if (repos.length < 1) {
          records.push({
            scope: "tokenRepo",
            token: tokenRef,
            account: tokenDec.account,
            pattern,
            isConfigIssue: pattern.isLiteral,
          });
        }
      }
    }

    tokenRepoRecords.set(tokenRef, records);

    return records;
  }

  function declaresAccountTargets(
    types: SecretDeclarationGitHubAccountSecretTypes,
  ): boolean {
    for (const type of SECRET_TYPES) {
      const setting = types[type];
      if (setting != null && setting !== false) return true;
    }

    return false;
  }

  function declaresRepoTargets(
    types: SecretDeclarationGitHubRepoSecretTypes,
  ): boolean {
    for (const type of SECRET_TYPES) {
      if (types[type] === true) return true;
    }

    return types.environments.length > 0;
  }

  function combineAccountTypes(
    base: SecretDeclarationGitHubAccountSecretTypes,
    additions: SecretDeclarationGitHubAccountSecretTypes,
  ): void {
    for (const type of SECRET_TYPES) {
      if (base[type] !== false && additions[type] != null) {
        base[type] = additions[type];
      }
    }
  }

  function overrideAccountTypes(
    base: SecretDeclarationGitHubAccountSecretTypes,
    additions: SecretDeclarationGitHubAccountSecretTypes,
  ): void {
    for (const type of SECRET_TYPES) {
      if (additions[type] != null) base[type] = additions[type];
    }
  }

  function combineRepoTypes(
    base: SecretDeclarationGitHubRepoSecretTypes,
    additions: SecretDeclarationGitHubRepoSecretTypes,
  ): void {
    for (const type of SECRET_TYPES) {
      if (base[type] !== false && additions[type] != null) {
        base[type] = additions[type];
      }
    }
  }

  function overrideRepoTypes(
    base: SecretDeclarationGitHubRepoSecretTypes,
    additions: SecretDeclarationGitHubRepoSecretTypes,
  ): void {
    for (const type of SECRET_TYPES) {
      if (additions[type] != null) base[type] = additions[type];
    }
  }
}
