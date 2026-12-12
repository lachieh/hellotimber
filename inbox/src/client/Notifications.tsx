import { reportError, track } from "./analytics";
import { useEffect, useRef, useState } from "react";
import { request } from "./api";

async function registerAlerts() {
  const key: unknown = await (await request("/push")).json();
  if (
    !key ||
    typeof key !== "object" ||
    !("publicKey" in key) ||
    typeof key.publicKey !== "string"
  ) {
    throw new Error("Missing push key");
  }
  const registration = await navigator.serviceWorker.ready;
  const subscription = await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: key.publicKey,
  });
  try {
    await request("/push", "POST", subscription);
  } catch (error) {
    await subscription.unsubscribe();
    throw error;
  }
}

async function disableAlerts() {
  const registration = await navigator.serviceWorker.ready;
  const subscription = await registration.pushManager.getSubscription();
  if (subscription) {
    await request("/push", "DELETE", { endpoint: subscription.endpoint });
    await subscription.unsubscribe();
  }
}

type Status = "loading" | "unsupported" | "denied" | "on" | "off" | "unavailable";

const descriptions = {
  loading: "Checking notification settings…",
  unsupported:
    "On iPhone, open this page in Safari, tap Share, then Add to Home Screen. Open Inbox from the Home Screen to enable notifications.",
  denied: "Allow notifications for Inbox in your browser or device settings, then reopen the app.",
  on: "New messages appear on this device without a preview of the text.",
  off: "Get an alert on this device when someone sends you a message.",
  unavailable: "Couldn’t check notifications. Reload the inbox to try again.",
};

export function Notifications() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [status, setStatus] = useState<Status>("loading");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    async function check() {
      if (!navigator.serviceWorker || !("PushManager" in window) || !("Notification" in window)) {
        setStatus("unsupported");
        return;
      }
      await navigator.serviceWorker.register("/sw.js", { type: "module" });
      if (Notification.permission === "denied") {
        setStatus("denied");
        return;
      }
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.getSubscription();
      if (subscription) await request("/push", "POST", subscription);
      setStatus(subscription ? "on" : "off");
    }
    void check().catch((error: unknown) => {
      reportError(error);
      setStatus("unavailable");
    });
  }, []);

  async function toggle() {
    setBusy(true);
    setError("");
    try {
      if (status === "on") {
        await disableAlerts();
        track("alerts disabled");
        setStatus("off");
      } else {
        const permission = await Notification.requestPermission();
        if (permission === "denied") setStatus("denied");
        if (permission === "granted") {
          await registerAlerts();
          track("alerts enabled");
          setStatus("on");
        }
      }
    } catch (error) {
      reportError(error);
      setError("Couldn’t update notifications. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function test() {
    setError("");
    try {
      const registration = await navigator.serviceWorker.ready;
      await registration.showNotification("Inbox test", { icon: "/icon-192.png" });
    } catch (error) {
      reportError(error);
      setError("Check notification permissions on this device.");
    }
  }

  return (
    <>
      <button
        className="icon"
        aria-label="Notifications"
        title="Notifications"
        onClick={() => dialog.current?.showModal()}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M5 11a7 7 0 0 1 14 0v3l2 4H3l2-4zM10 21h4M12 2v2" />
        </svg>
        {status === "on" && <span className="lamp" />}
      </button>
      <dialog ref={dialog} aria-labelledby="notification-title">
        <h2 id="notification-title">Notifications</h2>
        <p role="status">{descriptions[status]}</p>
        {error && <p role="alert">{error}</p>}
        <div className="actions">
          {(status === "on" || status === "off") && (
            <button className="primary" disabled={busy} onClick={toggle}>
              {status === "on" ? "Turn off" : "Turn on"}
            </button>
          )}
          {status === "on" && (
            <button disabled={busy} onClick={test}>
              Test alert
            </button>
          )}
          <button onClick={() => dialog.current?.close()}>Done</button>
        </div>
      </dialog>
    </>
  );
}
