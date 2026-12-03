export const EDITORIAL_POST = "/writing/how-i-built-a-nokia-3310";
export const EDITORIAL_ENDPOINT = "/__editorial-review";
export const EDITORIAL_HEADER = "x-hellotimber-editorial-review";

export interface EditorialProposal {
  readonly id: string;
  readonly title: string;
  readonly reason: string;
  readonly before: string;
  readonly after: string;
  readonly anchor?: string;
}

export interface EditorialSuggestion extends EditorialProposal {
  readonly revision: string;
}

interface SuggestionVersion {
  readonly id: string;
  readonly revision: string;
}

export type EditorialAction =
  | (SuggestionVersion & { readonly action: "approve" | "reject" })
  | (SuggestionVersion & { readonly action: "edit"; readonly replacement: string });

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isEditorialProposal(value: unknown): value is EditorialProposal {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    value.id !== "" &&
    typeof value.title === "string" &&
    typeof value.reason === "string" &&
    typeof value.before === "string" &&
    value.before !== "" &&
    typeof value.after === "string" &&
    (value.anchor === undefined || (typeof value.anchor === "string" && value.anchor.trim() !== ""))
  );
}

export function isEditorialSuggestion(value: unknown): value is EditorialSuggestion {
  return isRecord(value) && typeof value.revision === "string" && isEditorialProposal(value);
}

export function isEditorialAction(value: unknown): value is EditorialAction {
  if (!isRecord(value) || typeof value.id !== "string" || typeof value.revision !== "string") {
    return false;
  }
  const { action } = value;
  const fields = Object.keys(value);
  if (action === "edit") return fields.length === 4 && typeof value.replacement === "string";
  return fields.length === 3 && (action === "approve" || action === "reject");
}
