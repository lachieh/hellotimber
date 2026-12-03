import { Link, useRouter } from "@tanstack/react-router";
import { ArrowLeft, ArrowUpRight } from "lucide-react";
import type { MouseEvent, ReactNode } from "react";
import "./exp.css";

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

    // The Navigation API only exposes back entries within this origin. Older browsers
    // need the router's state for client transitions and the referrer for document loads.
    const canGoBack =
      window.navigation?.canGoBack ??
      (router.history.canGoBack() ||
        (window.history.length > 1 && document.referrer.startsWith(`${window.location.origin}/`)));
    if (!canGoBack) return;

    event.preventDefault();
    router.history.back();
  }

  return (
    <div className="exp">
      <header className="exp-bar">
        <Link to="/" className="exp-bar__home" aria-label="hellotimber, back" onClick={back}>
          <ArrowLeft size={14} strokeWidth={1} absoluteStrokeWidth aria-hidden="true" />
          <span>hellotimber</span>
        </Link>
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
