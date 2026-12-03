/**
 * Only while stylesheets are moving to StyleX: keeps an old class name on an element that has its
 * own StyleX styles, because a rule in a stylesheet that hasn't moved yet still selects through
 * it (`.post-body > .fig`, `.cat kbd`). Deleted, with every use, when the last stylesheet goes.
 */
export function withLegacyClass<P extends { className?: string }>(props: P, legacy: string): P {
  return { ...props, className: props.className ? `${legacy} ${props.className}` : legacy };
}
