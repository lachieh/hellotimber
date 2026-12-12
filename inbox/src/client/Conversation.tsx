import { reportError, track } from "./analytics";
import { useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { request, threadPath, type Message, type Thread } from "./api";

export const time = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" });
const date = new Intl.DateTimeFormat(undefined, {
  weekday: "short",
  month: "short",
  day: "numeric",
  year: "numeric",
});

export function Transcript({ messages, name }: { messages: Message[]; name: string }) {
  const list = useRef<HTMLDivElement>(null);
  const last = messages.at(-1);
  useLayoutEffect(() => {
    if (list.current) list.current.scrollTop = list.current.scrollHeight;
  }, [last?.id]);

  return (
    <div data-private className="transcript" role="log" aria-label="Messages" ref={list}>
      {messages.map((message, index) => {
        const previous = messages[index - 1];
        const day = date.format(message.createdAt);
        return (
          <div key={message.id}>
            {(!previous || date.format(previous.createdAt) !== day) && <p className="day">{day}</p>}
            <div className={message.sender}>
              <p className="bubble" dir="auto">
                {message.sender === "visitor" && message.text.startsWith(name + ": ")
                  ? message.text.slice(name.length + 2)
                  : message.text}
              </p>
              <span className="sr-only">{message.sender === "owner" ? "You" : name} at </span>
              <time dateTime={new Date(message.createdAt).toISOString()}>
                {time.format(message.createdAt)}
              </time>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function smsText(value: string) {
  return value
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/…/g, "...")
    .replace(/\s/g, " ");
}

interface Draft {
  text: string;
  clientId: string;
}

export function Composer({ thread, sent }: { thread?: Thread; sent: () => void }) {
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [sending, setSending] = useState<string>();
  const [failed, setFailed] = useState<string>();
  if (!thread) return null;
  const { id } = thread;
  const draft = drafts[id];
  const text = draft?.text ?? "";
  const invalid = /[^ -~]/.test(text);
  const canSend = !sending && !!text.trim() && !invalid && text.length <= 160;

  async function send(event: FormEvent) {
    event.preventDefault();
    if (!draft || !canSend) return;
    setSending(id);
    setFailed(undefined);
    try {
      await request(threadPath(id) + "/messages", "POST", draft);
      track("reply sent");
      setDrafts((current) => {
        const next = { ...current };
        delete next[id];
        return next;
      });
      sent();
    } catch (error) {
      reportError(error);
      setFailed(id);
    } finally {
      setSending(undefined);
    }
  }

  return (
    <form data-private onSubmit={send} className="composer">
      {thread.blocked ? (
        <p>Unblock this visitor to reply.</p>
      ) : (
        <>
          <div className="write">
            <textarea
              aria-label={"Reply to " + thread.name}
              placeholder="Write a reply"
              enterKeyHint="send"
              rows={2}
              value={text}
              readOnly={sending === id}
              aria-invalid={invalid || text.length > 160}
              aria-describedby="counter"
              onChange={(event) => {
                const next = { text: smsText(event.target.value), clientId: crypto.randomUUID() };
                setDrafts((current) => ({ ...current, [thread.id]: next }));
                setFailed(undefined);
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  event.currentTarget.form?.requestSubmit();
                }
              }}
            />
            <button className="primary" disabled={!canSend}>
              {sending === thread.id ? "Sending…" : failed === thread.id ? "Retry" : "Send"}
            </button>
          </div>
          <div className="hint" id="counter">
            <span role="status">
              {invalid
                ? "The Nokia accepts plain English letters, numbers and punctuation."
                : text.length > 160
                  ? "Shorten your reply to 160 characters."
                  : failed === thread.id
                    ? "Couldn’t confirm delivery. Retry this reply."
                    : ""}
            </span>
            <span>{text.length}/160</span>
          </div>
        </>
      )}
    </form>
  );
}
