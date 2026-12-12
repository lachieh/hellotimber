import { useEffect, useRef, useSyncExternalStore } from "react";
import * as stylex from "@stylexjs/stylex";
import { InkLabel } from "@heywood.dev/ui/layout/InkLabel";
import { rhythm } from "@heywood.dev/ui/tokens/rhythm.stylex";
import { type as typography } from "@heywood.dev/ui/tokens/font.stylex";
import { color } from "@heywood.dev/ui/tokens/color.stylex";
import { RouteLink } from "../../shell/Link";
import { CHAT } from "./content";
import { conversation } from "./conversation";

const styles = stylex.create({
  link: {
    position: "fixed",
    bottom: `max(${rhythm.three}, env(safe-area-inset-bottom))`,
    left: "50%",
    translate: "-50% 0",
    whiteSpace: "nowrap",
    zIndex: 4,
    paddingInline: rhythm.two,
    paddingBlock: rhythm.two,
    color: color.ink,
    backgroundColor: color.signal,
    fontSize: typography.body,
    lineHeight: rhythm.three,
  },
  transcript: { display: "grid", gap: rhythm.step, scrollMarginTop: rhythm.three },
  messages: {
    maxHeight: "40svh",
    overflowY: "auto",
    boxShadow: `inset 0 1px ${color.ink}`,
  },
  message: {
    paddingBlock: rhythm.two,
    paddingInlineEnd: rhythm.step,
    boxShadow: `inset 0 -1px ${color.hairline}`,
    lineHeight: rhythm.four,
    fontSize: typography.body,
    overflowWrap: "anywhere",
    whiteSpace: "pre-wrap",
  },
  byline: {
    display: "flex",
    justifyContent: "space-between",
    color: color.ink2,
    fontSize: typography.label,
    fontVariantNumeric: "tabular-nums",
    lineHeight: rhythm.three,
  },
});

function useConversation() {
  const state = useSyncExternalStore(
    conversation.subscribe,
    conversation.snapshot,
    conversation.serverSnapshot,
  );
  const unread = state.messages.filter((message) => message.sender === "owner").at(-1);
  return { ...state, unread: unread && unread.id > state.read ? unread.id : undefined };
}

export function UnreadReply() {
  const { unread } = useConversation();
  if (!unread) return null;
  return (
    <div role="status">
      <RouteLink to={CHAT.route} hash="conversation" style={styles.link}>
        New reply from Lachlan
      </RouteLink>
    </div>
  );
}

export function ChatMessages() {
  const { messages, unread, unavailable } = useConversation();
  const latest = useRef<HTMLLIElement>(null);
  const list = useRef<HTMLOListElement>(null);
  useEffect(() => {
    conversation.recover();
  }, []);
  useEffect(() => {
    if (!unread || !latest.current) return;
    const element = latest.current;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && !document.hidden) conversation.markRead(unread);
    });
    const observe = () => {
      observer.disconnect();
      if (!document.hidden) observer.observe(element);
    };
    observe();
    document.addEventListener("visibilitychange", observe);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", observe);
    };
  }, [unread]);
  useEffect(() => {
    if (list.current) list.current.scrollTop = 0;
  }, [messages.at(-1)?.id]);
  if (!messages.length && !unavailable) return null;
  return (
    <section id="conversation" {...stylex.props(styles.transcript)}>
      <InkLabel>Your conversation with Lachlan</InkLabel>
      {unavailable && (
        <p role="status">Can't check for replies. Try again when you're back online.</p>
      )}
      {messages.length > 0 && (
        <ol aria-label="Messages, newest first" {...stylex.props(styles.messages)}>
          {[...messages].reverse().map((message) => {
            const sent = new Date(message.createdAt);
            return (
              <li
                key={message.id}
                ref={message.id === unread ? latest : null}
                {...stylex.props(styles.message)}
              >
                <div {...stylex.props(styles.byline)}>
                  <span>{message.sender === "owner" ? "Lachlan" : "You"}</span>
                  <time dateTime={sent.toISOString()}>
                    {sent.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}
                  </time>
                </div>
                {message.sender === "owner" ? message.text : message.text.replace(/^[^:]*: /, "")}
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
