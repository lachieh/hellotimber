import type { PhoneKey } from "@heywood.dev/phone-core";

const names: Readonly<Record<string, string>> = {
  ArrowUp: "↑",
  ArrowDown: "↓",
  ArrowLeft: "←",
  ArrowRight: "→",
  Control: "Ctrl",
  Escape: "Esc",
  " ": "Space",
  Comma: ",",
  Period: ".",
  NumpadMultiply: "Numpad *",
  NumpadAdd: "Numpad +",
  PageUp: "Page Up",
  PageDown: "Page Down",
};

function keyLabel(name: string): string {
  return names[name] ?? name.replace(/^Numpad(?=[0-9]$)/, "Numpad ");
}

export function keyboardGuide(
  map:
    | Readonly<Partial<Record<"key" | "code" | "alt", Readonly<Record<string, string>>>>>
    | undefined,
  actions: readonly (readonly [PhoneKey, string])[],
) {
  const bindings = [
    ...Object.entries(map?.key ?? {}).map(([key, phone]) => [keyLabel(key), phone] as const),
    ...Object.entries(map?.code ?? {}).map(([code, phone]) => [keyLabel(code), phone] as const),
    ...Object.entries(map?.alt ?? {}).map(
      ([key, phone]) => [`Alt+${keyLabel(key)}`, phone] as const,
    ),
  ];
  return actions.flatMap(([phone, value]) => {
    const keys = bindings.filter(([, target]) => target === phone).map(([label]) => label);
    return keys.length === 0 ? [] : [{ label: keys.join(" / "), value }];
  });
}

export const directions = [
  ["2", "Up"],
  ["4", "Left"],
  ["6", "Right"],
  ["8", "Down"],
] as const;
