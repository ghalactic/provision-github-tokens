import { Octokit as OctokitAction } from "@octokit/action";
import { createAppAuth } from "@octokit/auth-app";
import { retry } from "@octokit/plugin-retry";
import { RequestError } from "@octokit/request-error";
import { GITHUB_API_VERSION } from "./github-api-version.js";
import type { AppInput } from "./type/input.js";

const CustomOctokit = OctokitAction.plugin(retry);

export type Octokit = InstanceType<typeof CustomOctokit>;

export type OctokitFactory = {
  actionOctokit: () => Octokit;
  appOctokit: (appsInput: AppInput[], appId: number) => Octokit;
  installationOctokit: (
    appsInput: AppInput[],
    appId: number,
    installationId: number,
  ) => Octokit;
};

export function createOctokitFactory(): OctokitFactory {
  let actionOctokit: Octokit | undefined;
  const appOctokits: Record<string, Octokit> = {};
  const installationOctokits: Record<string, Octokit> = {};

  return {
    actionOctokit: () => {
      return (actionOctokit ??= withApiVersion(new CustomOctokit()));
    },

    appOctokit: (appsInput, appId) => {
      const key = JSON.stringify({ appId });
      appOctokits[key] ??= withApiVersion(
        new CustomOctokit({
          authStrategy: createAppAuth,
          auth: { appId, privateKey: findPrivateKey(appsInput, appId) },
        }),
      );

      return appOctokits[key];
    },

    installationOctokit: (appsInput, appId, installationId) => {
      const key = JSON.stringify({ appId, installationId });
      installationOctokits[key] ??= withApiVersion(
        new CustomOctokit({
          authStrategy: createAppAuth,
          auth: {
            appId,
            installationId,
            privateKey: findPrivateKey(appsInput, appId),
          },
        }),
      );

      return installationOctokits[key];
    },
  };

  function findPrivateKey(appsInput: AppInput[], appId: number): string {
    for (const i of appsInput) {
      if (i.appId === appId) return i.privateKey;
    }

    throw new Error(`Unable to find app input for ID ${appId}`);
  }
}

export function withApiVersion<T extends { request: Octokit["request"] }>(
  octokit: T,
): T {
  return Object.assign(octokit, {
    request: octokit.request.defaults({
      headers: { "X-GitHub-Api-Version": GITHUB_API_VERSION },
    }),
  });
}

export function handleRequestError(
  error: unknown,
  handlers: Record<number, (error: RequestError) => void> = {},
): void {
  if (!(error instanceof RequestError)) throw error;

  const handler = handlers[error.status];

  if (!handler) {
    throw new Error(
      `Unexpected HTTP status ${error.status} from GitHub API: ` +
        error.message,
      { cause: error },
    );
  }

  handler(error);
}

export function requestErrorHasError(
  error: RequestError,
  match: object,
): boolean {
  // GitHub error response bodies are untyped.
  // eslint-disable-next-line typescript/no-unsafe-type-assertion
  const data = error.response?.data as RequestErrorData | undefined;

  if (!data) return false;

  for (const errorItem of data.errors) {
    let isMatch = true;

    for (const [key, value] of Object.entries(match)) {
      if (errorItem[key] !== value) {
        isMatch = false;
        break;
      }
    }

    if (isMatch) return true;
  }

  return false;
}

type RequestErrorData = {
  errors: Record<string, unknown>[];
};
