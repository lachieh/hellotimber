import { track } from "./analytics";
import { useEffect, useState } from "react";

export function useUpdates(refresh: () => void) {
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    let socket: WebSocket | undefined;
    let retry: number | undefined;
    let delay = 1000;

    function disconnect() {
      window.clearTimeout(retry);
      socket?.close();
      socket = undefined;
      setConnected(false);
    }

    function connect() {
      if (document.hidden || !navigator.onLine) {
        disconnect();
        return;
      }
      if (socket && socket.readyState <= WebSocket.OPEN) {
        refresh();
        return;
      }
      window.clearTimeout(retry);
      const url = new URL("/api/admin/events", location.origin);
      url.protocol = location.protocol === "https:" ? "wss:" : "ws:";
      const current = new WebSocket(url);
      socket = current;
      current.onopen = () => {
        if (current !== socket) return;
        delay = 1000;
        setConnected(true);
        refresh();
      };
      current.onmessage = refresh;
      current.onclose = () => {
        if (current !== socket) return;
        setConnected(false);
        refresh();
        retry = window.setTimeout(connect, delay);
        delay = Math.min(delay * 2, 30000);
      };
    }

    connect();
    window.addEventListener("online", connect);
    window.addEventListener("offline", disconnect);
    window.addEventListener("focus", connect);
    document.addEventListener("visibilitychange", connect);
    return () => {
      disconnect();
      window.removeEventListener("online", connect);
      window.removeEventListener("offline", disconnect);
      window.removeEventListener("focus", connect);
      document.removeEventListener("visibilitychange", connect);
    };
  }, [refresh]);

  return connected;
}

export function useSelection() {
  const selected = () => new URL(location.href).searchParams.get("thread");
  const [id, setId] = useState(selected);

  useEffect(() => {
    if (id) track("thread opened");
  }, [id]);

  function select(next: string | null) {
    const url = new URL("/", location.origin);
    if (next) url.searchParams.set("thread", next);
    if (!next && history.state?.fromInbox) {
      history.back();
      return;
    }
    if (next && !selected()) history.pushState({ fromInbox: true }, "", url);
    else history.replaceState(history.state, "", url);
    setId(next);
  }

  useEffect(() => {
    function open(event: MessageEvent<unknown>) {
      const value = event.data;
      if (
        value &&
        typeof value === "object" &&
        "threadId" in value &&
        typeof value.threadId === "string"
      ) {
        select(value.threadId);
      }
    }
    const sync = () => setId(selected());
    window.addEventListener("popstate", sync);
    navigator.serviceWorker?.addEventListener("message", open);
    return () => {
      window.removeEventListener("popstate", sync);
      navigator.serviceWorker?.removeEventListener("message", open);
    };
  }, []);

  return { id, select };
}
