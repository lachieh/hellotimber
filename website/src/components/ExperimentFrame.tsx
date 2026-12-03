import { useRouter } from "@tanstack/react-router";
import { ArrowLeft, ArrowUpRight } from "lucide-react";
import { useEffect, useState, type MouseEvent, type ReactNode } from "react";
import "./experiment-frame.css";

const HOME = { href: "/", back: false };

function backDestination() {
  const { navigation, location } = window;
  if (navigation !== undefined) {
    const index = navigation.currentEntry?.index ?? 0;
    const previous = index > 0 ? navigation.entries()[index - 1]?.url : undefined;
    if (previous?.startsWith(`${location.origin}/`)) return { href: previous, back: true };
    return HOME;
  }

  // The referrer can omit the fragment. Use it as a normal link when the exact
  // history entry is unavailable, so the displayed URL is the one we follow.
  const referrer = document.referrer;
  return window.history.length > 1 && referrer.startsWith(`${location.origin}/`)
    ? { href: referrer, back: false }
    : HOME;
}

/**
 * The thin frame every experiment under `/exp` shares (plan 32 D17): a Back link,
 * the experiment's title and a link to its write-up.
 */
export function ExpFrame({
  title,
  subtitle,
  writeUp,
  children,
}: {
  title: string;
  subtitle?: string;
  /** The post about the experiment: `/writing/<slug>`. */
  writeUp?: { href: string; label: string };
  children: ReactNode;
}) {
  const router = useRouter();
  const [backHref, setBackHref] = useState(HOME.href);
  useEffect(() => {
    const update = () => setBackHref(backDestination().href);
    update();
    window.navigation?.addEventListener("currententrychange", update);
    window.addEventListener("pageshow", update);
    return () => {
      window.navigation?.removeEventListener("currententrychange", update);
      window.removeEventListener("pageshow", update);
    };
  }, []);

  function back(event: MouseEvent<HTMLAnchorElement>) {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.altKey ||
      event.ctrlKey ||
      event.shiftKey
    )
      return;

    const current = backDestination();
    if (!current.back || current.href !== event.currentTarget.href) return;

    event.preventDefault();
    router.history.back();
  }

  return (
    <div className="exp" data-page="instrument">
      <header className="exp-bar">
        <a href={backHref} className="exp-bar__home" aria-label="hellotimber, back" onClick={back}>
          <ArrowLeft size={14} strokeWidth={1} absoluteStrokeWidth aria-hidden="true" />
          <span>hellotimber</span>
        </a>
        <span className="exp-bar__rule" aria-hidden="true" />
        <h1 className="exp-bar__title">
          {title}
          {subtitle !== undefined && <span className="exp-bar__subtitle">{subtitle}</span>}
        </h1>
        {writeUp !== undefined && (
          <a className="exp-bar__writeup" href={writeUp.href}>
            {writeUp.label}
            <ArrowUpRight size={14} strokeWidth={1} absoluteStrokeWidth aria-hidden="true" />
          </a>
        )}
      </header>
      <main className="exp-main">{children}</main>
    </div>
  );
}
