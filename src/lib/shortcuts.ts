export interface ShortcutDef {
  keys: string;
  description: string;
}

export const SHORTCUTS: readonly ShortcutDef[] = [
  { keys: "/", description: "Focus issue search" },
  { keys: "n", description: "Create a new issue" },
  { keys: "Esc", description: "Clear and blur search, or close dialog" },
  { keys: "?", description: "Open or close keyboard shortcuts help" },
];

export function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  if (target.isContentEditable) return true;
  return target.closest('[contenteditable="true"], [contenteditable=""]') !== null;
}
