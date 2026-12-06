import type { PhrasingContent } from "mdast";
import { inlineCode, strong, text } from "./markdown.js";
import type {
  AccountOrRepoSecretType,
  ProvisionRequestTarget,
} from "./provision-request.js";

export function secretTypeLabel(type: AccountOrRepoSecretType): string {
  switch (type) {
    case "actions":
      return "GitHub Actions";
    case "agents":
      return "GitHub Agents";
    case "codespaces":
      return "GitHub Codespaces";
    case "dependabot":
      return "Dependabot";
  }

  /* istanbul ignore next - @preserve */
  throw new Error(
    `Invariant violation: Unexpected secret type ${JSON.stringify(type)}`,
  );
}

export function secretTypeText(target: ProvisionRequestTarget): string {
  if (target.type === "environment") {
    return `GitHub environment ${target.target.environment}`;
  }

  return secretTypeLabel(target.type);
}

export function secretTypeMdast(
  target: ProvisionRequestTarget,
): PhrasingContent[] {
  const type = target.type;

  switch (target.type) {
    case "actions":
      return [strong(text("GitHub Actions"))];
    case "agents":
      return [strong(text("GitHub Agents"))];
    case "codespaces":
      return [strong(text("GitHub Codespaces"))];
    case "dependabot":
      return [strong(text("Dependabot"))];
    case "environment":
      return [
        strong(text("GitHub environment")),
        text(" "),
        inlineCode(target.target.environment),
      ];
  }

  /* istanbul ignore next - @preserve */
  throw new Error(
    `Invariant violation: Unexpected secret type ${JSON.stringify(type)}`,
  );
}
