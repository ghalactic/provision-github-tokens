import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { GITHUB_API_VERSION } from "../src/github-api-version.ts";

const url =
  "https://raw.githubusercontent.com/github/docs/main/src/github-apps/data/" +
  `fpt-${GITHUB_API_VERSION}/server-to-server-permissions.json`;

const destination = resolve(
  import.meta.dirname,
  "../out/github-app-permissions.json",
);

const response = await fetch(url);

if (!response.ok) {
  throw new Error(
    `Failed to fetch ${url}: ${response.status} ${response.statusText}`,
  );
}

await mkdir(dirname(destination), { recursive: true });
await writeFile(destination, await response.text());
