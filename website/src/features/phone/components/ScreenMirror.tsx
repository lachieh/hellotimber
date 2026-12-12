import { VisuallyHidden } from "@heywood.dev/ui/layout/VisuallyHidden";

/** What the LCD shows, as text in a polite live region: the phone for a screen reader. */
export function ScreenMirror({ children }: { children: string }) {
  return (
    <VisuallyHidden aria-live="polite" role="status">
      {children}
    </VisuallyHidden>
  );
}
