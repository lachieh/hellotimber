// The dev server's end of the feedback picker: `POST /__feedback` appends the note, stamped, to
// the inbox file, one JSON object per line, and `/__editorial-review` serves the review of `source`.
import { appendFile, mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import type { Plugin } from "vite-plus";
import { EDITORIAL_ENDPOINT } from "./editorial.ts";
import { editorialMiddleware } from "./editorial-http.ts";
import { createEditorialReview } from "./editorial-review.ts";
import { FEEDBACK_ENDPOINT, type Feedback } from "./feedback.ts";
import type { InspectMdx } from "./inspect-mdx.ts";

export { mdxInspector, type InspectMdx, type MdxInspection } from "./inspect-mdx.ts";

const MAX_BYTES = 100_000;

function isFeedback(value: unknown): value is Feedback {
  if (typeof value !== "object" || value === null) return false;
  const { comment, url } = value as Record<string, unknown>;
  return typeof comment === "string" && comment.trim() !== "" && typeof url === "string";
}

/** Append one note to the inbox; the stamped line, or why the body isn't a note. */
export async function recordFeedback(
  body: string,
  inbox: string,
  receivedAt: Date,
): Promise<{ ok: true; line: string } | { ok: false; error: string }> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(body);
  } catch {
    return { ok: false, error: "The body isn't JSON." };
  }
  if (!isFeedback(parsed)) return { ok: false, error: "A note needs a comment and a url." };
  const line = JSON.stringify({ receivedAt: receivedAt.toISOString(), ...parsed });
  await mkdir(dirname(inbox), { recursive: true });
  await appendFile(inbox, `${line}\n`);
  return { ok: true, line };
}

export function feedbackInbox({
  inbox,
  source,
  inspect,
  onFeedback,
}: {
  /** The JSONL file notes are appended to; the review's files sit beside it. */
  inbox: string;
  /** The MDX file the editorial review edits. */
  source: string;
  /** Checks an edited `source` before it is written (`mdxInspector`). */
  inspect: InspectMdx;
  /** Called with each note's inbox line once it is written, to tell whoever acts on the inbox. */
  onFeedback?: (line: string) => void;
}): Plugin {
  return {
    name: "hellotimber:feedback-inbox",
    apply: "serve",
    configureServer(server) {
      const review = createEditorialReview(
        {
          source,
          proposals: join(dirname(inbox), "editorial-suggestions.json"),
          decisions: join(dirname(inbox), "editorial-decisions.json"),
        },
        inspect,
      );
      const handleReview = editorialMiddleware(review, server.config.logger);
      server.middlewares.use((req, res, next) => {
        if (req.url !== EDITORIAL_ENDPOINT) {
          next();
          return;
        }
        handleReview(req, res);
      });
      server.middlewares.use(FEEDBACK_ENDPOINT, (req, res) => {
        if (req.method !== "POST") {
          res.statusCode = 405;
          res.end();
          return;
        }
        let body = "";
        req.setEncoding("utf8");
        req.on("data", (chunk: string) => {
          body += chunk;
          if (body.length > MAX_BYTES) req.destroy();
        });
        req.on("end", () => {
          void recordFeedback(body, inbox, new Date()).then((result) => {
            res.statusCode = result.ok ? 204 : 400;
            res.end(result.ok ? undefined : result.error);
            if (!result.ok) return;
            server.config.logger.info(`feedback → ${inbox}`, { timestamp: true });
            onFeedback?.(result.line);
          });
        });
      });
    },
  };
}
