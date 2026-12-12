import { reportError, track } from "./analytics";
import { useCallback, useEffect, useState } from "react";
import { readMessages, readThreads, request, threadPath, type Message, type Thread } from "./api";
import { useUpdates } from "./updates";

export function useInbox(id: string | null) {
  const [threads, setThreads] = useState<Thread[]>();
  const [history, setHistory] = useState<{ id: string; messages: Message[] }>();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [revision, setRevision] = useState(0);
  const refresh = useCallback(() => setRevision((value) => value + 1), []);

  useEffect(() => {
    let active = true;
    async function load() {
      const list = await readThreads();
      if (!active) return;
      const messages =
        id && list.some((thread) => thread.id === id) ? await readMessages(id) : undefined;
      if (!active) return;
      setThreads(list);
      setHistory(id && messages ? { id, messages } : undefined);
      setError("");
    }
    void load().catch((cause: unknown) => {
      if (!active) return;
      reportError(cause);
      setError(
        cause instanceof Error && cause.name === "Error"
          ? cause.message
          : "Couldn’t refresh the inbox.",
      );
    });
    return () => {
      active = false;
    };
  }, [id, revision]);

  const connected = useUpdates(refresh);
  const thread = threads?.find((item) => item.id === id);
  const messages = history?.id === id ? history?.messages : undefined;
  useEffect(() => {
    const lastId = messages?.at(-1)?.id;
    if (!id || !lastId || !thread?.unread || document.hidden) return;
    void request(threadPath(id), "PATCH", { readThrough: lastId })
      .then(refresh)
      .catch((error: unknown) => {
        reportError(error);
        setError("Couldn’t mark the conversation as read.");
      });
  }, [id, messages, thread?.unread, refresh]);

  async function update(patch: { blocked: boolean } | { archived: boolean }) {
    if (!id || pending) return;
    setPending(true);
    try {
      await request(threadPath(id), "PATCH", patch);
      if ("archived" in patch) track(patch.archived ? "thread archived" : "thread restored");
      else track(patch.blocked ? "thread blocked" : "thread unblocked");
      refresh();
    } catch (error) {
      reportError(error);
      setError("Couldn’t update this conversation. Try again.");
    } finally {
      setPending(false);
    }
  }

  useEffect(() => {
    const unread = threads?.reduce((sum, item) => sum + item.unread, 0) ?? 0;
    document.title = (unread ? "(" + unread + ") " : "") + "Inbox · heywood.dev";
  }, [threads]);

  return { threads, thread, messages, connected, error, refresh, update, pending };
}
