// GitHub's alerts in a post: a blockquote that opens `[!NOTE]` (or TIP, IMPORTANT, WARNING,
// CAUTION) becomes an `<aside class="post-callout">` titled with its kind, or with the rest of that
// first line (`> [!NOTE] TL;DR`, as Obsidian allows). Any other blockquote stays a quote.

interface Node {
  type: string;
  value?: string;
  children?: Node[];
  data?: { hName?: string; hProperties?: Record<string, unknown> };
}

export const ALERT_KINDS = ["note", "tip", "important", "warning", "caution"] as const;
export type AlertKind = (typeof ALERT_KINDS)[number];

const MARKER = /^\[!(note|tip|important|warning|caution)\][^\S\n]*([^\n]*)\n?/i;

const TITLES: Record<AlertKind, string> = {
  note: "Note",
  tip: "Tip",
  important: "Important",
  warning: "Warning",
  caution: "Caution",
};

function alertOf(quote: Node): void {
  const first = quote.children?.[0];
  const text = first?.type === "paragraph" ? first.children?.[0] : undefined;
  if (first === undefined || text?.type !== "text" || text.value === undefined) return;
  const match = MARKER.exec(text.value);
  if (match === null) return;
  const kind = match[1]!.toLowerCase() as AlertKind;
  const title = match[2]!.trim() || TITLES[kind];

  text.value = text.value.slice(match[0].length);
  if (text.value === "") first.children!.shift();
  if (first.children!.length === 0) quote.children!.shift();

  quote.data = {
    hName: "aside",
    hProperties: { className: ["post-callout"], dataKind: kind, ariaLabel: title },
  };
  quote.children = [
    {
      type: "paragraph",
      data: { hProperties: { className: ["post-callout__title"] } },
      children: [{ type: "text", value: title }],
    },
    {
      type: "alertBody",
      data: { hName: "div", hProperties: { className: ["post-callout__body"] } },
      children: quote.children!,
    },
  ];
}

function walk(node: Node): void {
  if (node.type === "blockquote") alertOf(node);
  for (const child of node.children ?? []) walk(child);
}

export function remarkAlerts() {
  return (tree: Node) => walk(tree);
}
