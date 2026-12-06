import type { PhrasingContent } from "mdast";
import { repoRefToString } from "./github-reference.js";
import { DASH_ICON, FAIL_ICON } from "./icon.js";
import { inlineCode, text } from "./markdown.js";
import type {
  AccountOrRepoSecretType,
  UnresolvedPattern,
} from "./provision-request.js";
import { secretTypeLabel } from "./secret-type.js";

export function unresolvedPatternIcon(record: UnresolvedPattern): string {
  return record.isConfigIssue ? FAIL_ICON : DASH_ICON;
}

export function hasUnresolvedConfigIssue(
  patterns: readonly UnresolvedPattern[],
): boolean {
  for (const record of patterns) {
    if (record.isConfigIssue) return true;
  }

  return false;
}

export function unresolvedPatternMdast(
  record: UnresolvedPattern,
): PhrasingContent[] {
  const content: PhrasingContent[] = [];

  for (const part of unresolvedPatternParts(record)) {
    content.push(part.code ? inlineCode(part.text) : text(part.text));
  }

  return content;
}

export function unresolvedPatternText(record: UnresolvedPattern): string {
  let rendered = "";

  for (const part of unresolvedPatternParts(record)) {
    rendered += part.text;
  }

  return rendered;
}

type PhrasePart = {
  text: string;
  code?: boolean;
};

function unresolvedPatternParts(record: UnresolvedPattern): PhrasePart[] {
  switch (record.scope) {
    case "repo":
      return [
        { text: "repo pattern " },
        { text: record.pattern.toString(), code: true },
        {
          text: " didn't resolve to any repository reachable by a provisioner",
        },
      ];

    case "account":
      return [
        { text: "account pattern " },
        { text: record.pattern.toString(), code: true },
        { text: " didn't resolve to any account reachable by a provisioner" },
      ];

    case "selectedRepo":
      return [
        { text: "selected-repo pattern " },
        { text: record.pattern.toString(), code: true },
        { text: " for account " },
        { text: record.account, code: true },
        { text: ` (${secretTypesLabel(record.secretTypes)})` },
        {
          text: " didn't resolve to any repository reachable by a provisioner",
        },
      ];

    case "environment":
      return [
        { text: "environment pattern " },
        { text: record.pattern.toString(), code: true },
        { text: " didn't resolve to any environment in " },
        { text: repoRefToString(record.repo), code: true },
      ];

    case "tokenRepo":
      return [
        { text: "token declaration " },
        { text: record.token, code: true },
        { text: " repo pattern " },
        { text: record.pattern.toString(), code: true },
        { text: " didn't resolve to any repository reachable by an issuer" },
      ];
  }

  /* istanbul ignore next - exhaustive over UnresolvedPattern - @preserve */
  throw new Error(
    "Invariant violation: Unexpected unresolved pattern scope " +
      JSON.stringify((record as { scope: string }).scope),
  );
}

function secretTypesLabel(types: AccountOrRepoSecretType[]): string {
  let labels = "";

  for (let i = 0; i < types.length; ++i) {
    if (i > 0) labels += i === types.length - 1 ? " and " : ", ";
    labels += secretTypeLabel(types[i]);
  }

  return labels;
}
