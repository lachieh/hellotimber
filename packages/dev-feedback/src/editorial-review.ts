import { createHash, randomUUID } from "node:crypto";
import { readFileSync, renameSync } from "node:fs";
import { readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import {
  isEditorialProposal,
  isRecord,
  type EditorialAction,
  type EditorialProposal,
  type EditorialSuggestion,
} from "./editorial.ts";
import type { InspectMdx } from "./inspect-mdx.ts";

interface EditorialPaths {
  readonly source: string;
  readonly proposals: string;
  readonly decisions: string;
}

interface SavedProposal {
  readonly id: string;
  readonly proposal: string;
  readonly replacement?: string;
}

type Decision = SavedProposal &
  (
    | { readonly status: "pending" | "approved" | "rejected" }
    | { readonly status: "applying"; readonly original: string; readonly result: string }
  );

export class EditorialError extends Error {
  readonly status: 409 | 422;

  // No parameter property: Node loads this file as it is when a Vite config imports the package.
  constructor(status: 409 | 422, message: string) {
    super(message);
    this.status = status;
  }
}

function digest(text: string): string {
  return createHash("sha256").update(text).digest("hex");
}

function isDecision(value: unknown): value is Decision {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.proposal === "string" &&
    (value.replacement === undefined || typeof value.replacement === "string") &&
    (value.status === "pending" ||
      value.status === "approved" ||
      value.status === "rejected" ||
      (value.status === "applying" &&
        typeof value.original === "string" &&
        typeof value.result === "string"))
  );
}

async function readList<T>(path: string, check: (value: unknown) => value is T): Promise<T[]> {
  let contents: string;
  try {
    contents = await readFile(path, "utf8");
  } catch (error) {
    if (isRecord(error) && error.code === "ENOENT") return [];
    throw error;
  }
  const list: unknown = JSON.parse(contents);
  if (!Array.isArray(list) || !list.every(check))
    throw new Error(`Invalid editorial file: ${path}`);
  return list;
}

async function writeAtomic(
  path: string,
  contents: string,
  beforeRename?: () => void,
): Promise<void> {
  const temporary = `${path}.${randomUUID()}.tmp`;
  const mode = beforeRename ? (await stat(path)).mode : 0o600;
  try {
    await writeFile(temporary, contents, { flag: "wx", mode });
    if (beforeRename === undefined) {
      await rename(temporary, path);
    } else {
      beforeRename();
      renameSync(temporary, path);
    }
  } finally {
    await rm(temporary, { force: true });
  }
}

function replaceOnce(source: string, proposal: EditorialProposal, after: string): string {
  const start = source.indexOf(proposal.before);
  if (start === -1 || source.indexOf(proposal.before, start + 1) !== -1) {
    const reason = start === -1 ? "no longer appears" : "appears more than once";
    throw new EditorialError(409, `Source conflict. The original snippet ${reason} in the post.`);
  }
  return source.slice(0, start) + after + source.slice(start + proposal.before.length);
}

function matchesReviewedFrontmatter(
  frontmatter: string,
  original: string,
  proposal: EditorialProposal,
  replacement: string,
): boolean {
  if (frontmatter === original) return true;

  const field = /^(title|lcd|summary):[^\r\n]*$/.exec(proposal.before)?.[1];
  if (field === undefined) return false;

  const matchesField = (line: string) => line.startsWith(field + ":") && !/[\r\n]/.test(line);
  if (!matchesField(proposal.after) || !matchesField(replacement)) return false;

  const lines = original.split(/(\r?\n)/);
  const index = lines.indexOf(proposal.after);
  if (index === -1) return false;
  lines[index] = replacement;
  return frontmatter === lines.join("");
}

export function createEditorialReview(paths: EditorialPaths, inspect: InspectMdx) {
  let work: Promise<unknown> = Promise.resolve();
  function serialize<T>(task: () => Promise<T>): Promise<T> {
    const result = work.then(task);
    work = result.catch(() => undefined);
    return result;
  }

  function saveDecisions(decisions: readonly Decision[]) {
    return writeAtomic(paths.decisions, `${JSON.stringify(decisions, null, 2)}\n`);
  }

  async function load() {
    const [proposals, decisions] = await Promise.all([
      readList(paths.proposals, isEditorialProposal),
      readList(paths.decisions, isDecision),
    ]);
    if (new Set(proposals.map(({ id }) => id)).size !== proposals.length) {
      throw new Error("Editorial suggestion IDs must be unique.");
    }
    if (decisions.some(({ status }) => status === "applying")) {
      const current = digest(await readFile(paths.source, "utf8"));
      // The journal precedes the source rename so an interrupted approval can be retried.
      const recovered = decisions.map((decision): Decision => {
        if (decision.status !== "applying") return decision;
        const { result, original, status: _status, ...saved } = decision;
        if (current === result) return { ...saved, status: "approved" };
        if (current === original) return { ...saved, status: "pending" };
        return decision;
      });
      if (recovered.some((decision, index) => decision !== decisions[index])) {
        await saveDecisions(recovered);
      }
      return { proposals, decisions: recovered };
    }
    return { proposals, decisions };
  }

  function pending(proposals: EditorialProposal[], decisions: Decision[]) {
    const byId = new Map(decisions.map((decision) => [decision.id, decision]));
    return proposals.flatMap((proposal) => {
      const version = digest(JSON.stringify([proposal.before, proposal.after]));
      const prior = byId.get(proposal.id);
      const decision = prior?.proposal === version ? prior : undefined;
      if (decision?.status === "approved" || decision?.status === "rejected") return [];
      const replacement = decision?.replacement;
      const revision = digest(JSON.stringify([version, replacement]));
      const suggestion: EditorialSuggestion = {
        ...proposal,
        after: replacement ?? proposal.after,
        revision,
      };
      return [{ proposal, version, replacement, suggestion, status: decision?.status }];
    });
  }

  async function decide(request: EditorialAction) {
    const { proposals, decisions } = await load();
    const item = pending(proposals, decisions).find(
      ({ suggestion }) => suggestion.id === request.id,
    );
    if (item === undefined || item.suggestion.revision !== request.revision) {
      throw new EditorialError(409, "This suggestion changed. Reload Review and try again.");
    }
    const others = decisions.filter(({ id }) => id !== request.id);
    const draft = request.action === "edit" ? request.replacement : item.replacement;
    const replacement = draft === item.proposal.after ? undefined : draft;
    const saved: SavedProposal = {
      id: request.id,
      proposal: item.version,
      ...(replacement === undefined ? {} : { replacement }),
    };

    if (request.action === "reject") {
      await saveDecisions([...others, { ...saved, status: "rejected" }]);
      return;
    }

    if (item.status === "applying") {
      throw new EditorialError(
        409,
        "Source conflict. The post changed after an interrupted approval.",
      );
    }

    const source = await readFile(paths.source, "utf8");
    const next = replaceOnce(source, item.proposal, replacement ?? item.proposal.after);
    try {
      const checked = await inspect(next, paths.source);
      if (replacement !== undefined) {
        const trusted = await inspect(
          replaceOnce(source, item.proposal, item.proposal.after),
          paths.source,
        );
        if (
          !matchesReviewedFrontmatter(
            checked.frontmatter,
            trusted.frontmatter,
            item.proposal,
            replacement,
          ) ||
          checked.protectedSyntax !== trusted.protectedSyntax
        ) {
          throw new Error(
            "Use Markdown. Keep existing MDX, HTML and unsafe links unchanged. For a title, LCD label or summary, keep the same field on one line.",
          );
        }
      }
    } catch (error) {
      throw new EditorialError(
        422,
        error instanceof Error ? error.message : "The replacement is not valid Markdown.",
      );
    }

    const checkSource = () => {
      if (readFileSync(paths.source, "utf8") !== source) {
        throw new EditorialError(
          409,
          "Source conflict. The post changed during review. Try again.",
        );
      }
    };

    if (request.action === "edit") {
      checkSource();
      await saveDecisions([...others, { ...saved, status: "pending" }]);
      return;
    }

    await saveDecisions([
      ...others,
      { ...saved, status: "applying", original: digest(source), result: digest(next) },
    ]);
    try {
      if (next !== source) await writeAtomic(paths.source, next, checkSource);
      else checkSource();
    } catch (error) {
      await saveDecisions([...others, { ...saved, status: "pending" }]);
      throw error;
    }
    await saveDecisions([...others, { ...saved, status: "approved" }]);
  }

  return {
    list: () =>
      serialize(async () => {
        const { proposals, decisions } = await load();
        return pending(proposals, decisions).map(({ suggestion }) => suggestion);
      }),
    decide: (request: EditorialAction) => serialize(() => decide(request)),
  };
}
