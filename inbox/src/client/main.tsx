import { start } from "./analytics";
import { createRoot } from "react-dom/client";
import { useState } from "react";
import { Composer, time, Transcript } from "./Conversation";
import { Notifications } from "./Notifications";
import { accessDenied, type Thread } from "./api";
import { useInbox } from "./inbox";
import { useSelection } from "./updates";
import "./style.css";

const shortDate = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" });

function ThreadRow({
  thread,
  selected,
  open,
}: {
  thread: Thread;
  selected: boolean;
  open: () => void;
}) {
  const date = new Date(thread.updatedAt);
  const formatter = date.toDateString() === new Date().toDateString() ? time : shortDate;
  return (
    <button className="thread" aria-current={selected || undefined} onClick={open}>
      <span className="name">{thread.name}</span>
      <time dateTime={date.toISOString()}>{formatter.format(date)}</time>
      <span className="preview">{thread.lastMessage}</span>
      {thread.blocked ? (
        <span className="status">Blocked</span>
      ) : (
        thread.unread > 0 && (
          <span className="unread">
            {thread.unread}
            <span className="sr-only"> unread</span>
          </span>
        )
      )}
    </button>
  );
}

function App() {
  const { id, select } = useSelection();
  const { threads, thread, messages, connected, error, refresh, pending, update } = useInbox(id);
  const [archive, setArchive] = useState(false);
  const archived = thread?.archived ?? archive;
  const visible = threads?.filter((item) => item.archived === archived);

  function showList(next: boolean) {
    setArchive(next);
    select(null);
  }

  return (
    <main className={id ? "open" : undefined}>
      <section className="directory" aria-label="Conversations">
        <header>
          <img src="/icon-192.png" alt="" width="36" height="36" />
          <h1>Inbox</h1>
          <Notifications />
        </header>
        <nav aria-label="Folders">
          <button aria-pressed={!archived} onClick={() => showList(false)}>
            Messages
          </button>
          <button aria-pressed={archived} onClick={() => showList(true)}>
            Archive
          </button>
        </nav>
        <div className="threads" data-private>
          {!visible && !error && (
            <p className="empty" role="status">
              Loading conversations…
            </p>
          )}
          {visible?.map((item) => (
            <ThreadRow
              key={item.id}
              thread={item}
              selected={id === item.id}
              open={() => select(item.id)}
            />
          ))}
          {visible?.length === 0 && (
            <p className="empty">
              {archived
                ? "No archived conversations."
                : "Messages from the Nokia on heywood.dev will appear here."}
            </p>
          )}
        </div>
        <footer>
          <span className={connected ? "lamp" : "off"} />
          {connected ? "Connected" : "Reconnecting…"}
          <span>heywood.dev</span>
        </footer>
      </section>
      <section className="conversation" aria-label="Conversation">
        {id ? (
          <>
            <header>
              <button
                className="icon back"
                onClick={() => showList(archived)}
                aria-label="Back to conversations"
              >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="m11 5-7 7 7 7M4 12h16" />
                </svg>
              </button>
              <h2 data-private>{thread?.name ?? "Conversation"}</h2>
              {thread && (
                <div className="actions">
                  <button onClick={() => update({ archived: !thread.archived })} disabled={pending}>
                    {thread.archived ? "Restore" : "Archive"}
                  </button>
                  <button onClick={() => update({ blocked: !thread.blocked })} disabled={pending}>
                    {thread.blocked ? "Unblock" : "Block"}
                  </button>
                </div>
              )}
            </header>
            {thread && messages ? (
              <Transcript key={thread.id} messages={messages} name={thread.name} />
            ) : (
              !error && (
                <p className="empty">
                  {threads && !thread ? "Conversation unavailable." : "Loading messages…"}
                </p>
              )
            )}
          </>
        ) : (
          <div className="unselected">
            <p>Choose a conversation to read and reply.</p>
          </div>
        )}
        <Composer thread={thread} sent={refresh} />
      </section>
      {error && (
        <div role="alert" className="error">
          {error}
          <button onClick={refresh}>Retry</button>
          <button onClick={() => location.reload()}>Reload</button>
        </div>
      )}
    </main>
  );
}

void start();
const root = createRoot(document.getElementById("root")!);
accessDenied.addEventListener("denied", () => {
  document.title = "Inbox · heywood.dev";
  root.render(
    <div className="unselected" role="alert">
      <button className="primary" onClick={() => location.reload()}>
        Sign in to Inbox
      </button>
    </div>,
  );
});
root.render(<App />);
