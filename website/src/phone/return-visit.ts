// Whether the phone has already formed in this tab. A reload (the dev server reconnecting, a
// mobile browser discarding the tab in the background) brings the phone back at rest, not
// through the loading bar and the reveal again; a new tab gets the full entrance.
const KEY = "hellotimber.phone-formed";

/** Runs in the head before first paint: marks `<html data-phone-formed>` on a return visit, so
 *  the server-rendered drawing hides its loading bar (styles.css). */
export const RETURN_VISIT_SCRIPT = `try{if(sessionStorage.getItem(${JSON.stringify(KEY)}))document.documentElement.dataset.phoneFormed=""}catch(e){}`;

export function hasFormedThisSession(): boolean {
  try {
    return window.sessionStorage.getItem(KEY) !== null;
  } catch {
    return false;
  }
}

export function markFormed(): void {
  try {
    window.sessionStorage.setItem(KEY, "1");
  } catch {
    // Storage refused: every load gets the entrance.
  }
}
