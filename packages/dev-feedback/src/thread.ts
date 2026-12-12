// Hands each note from the feedback picker to a T3 Code thread, so the agent working on the site
// gets it as its next turn whatever harness it runs in. `FEEDBACK_THREAD` names the thread; an
// agent's own shell already carries `T3CODE_THREAD_ID`, so a dev server an agent starts reports to
// that agent. `t3 thread send` queues the message on a busy thread and never interrupts it.
import { spawn } from "node:child_process";

export interface FeedbackThread {
  thread: string;
  cli: string;
}

export function feedbackThreadFrom(env: Record<string, string | undefined>): FeedbackThread | null {
  const thread = env.FEEDBACK_THREAD ?? env.T3CODE_THREAD_ID;
  if (!thread || thread === "off") return null;
  return { thread, cli: env.T3CODE_CLI_PATH ?? bundledCli(env) };
}

/**
 * The `t3` T3 Code installs beside the app, which always matches the running server; a `t3` from
 * npm refuses to run against a server of another version, and shells such as a Herdr pane may not
 * have T3 Code's directory on PATH.
 */
function bundledCli(env: Record<string, string | undefined>): string {
  const home = env.T3CODE_HOME ?? (env.HOME ? `${env.HOME}/.t3` : undefined);
  return home ? `${home}/bin/t3` : "t3";
}

export function feedbackMessage(line: string): string {
  return [
    "New note from the dev feedback picker, appended to `.feedback/inbox.jsonl`.",
    "Find the picked element in the source (`source` is its file:line when present), act on the",
    "comment, and reply with what you changed.",
    "",
    "```json",
    line,
    "```",
  ].join("\n");
}

export function sendFeedback(
  { thread, cli }: FeedbackThread,
  line: string,
  log: (message: string) => void,
): void {
  const child = spawn(cli, ["thread", "send", thread, "-"], { stdio: ["pipe", "ignore", "pipe"] });
  let stderr = "";
  child.stderr.setEncoding("utf8").on("data", (chunk: string) => (stderr += chunk));
  child.on("error", (error) => log(`feedback → thread ${thread} failed: ${error.message}`));
  child.on("close", (code) => {
    if (code === 0) log(`feedback → thread ${thread}`);
    else log(`feedback → thread ${thread} failed (exit ${code}): ${stderr.trim()}`);
  });
  child.stdin.end(feedbackMessage(line));
}
