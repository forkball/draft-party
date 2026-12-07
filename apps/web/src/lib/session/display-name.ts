import { sanitizeDisplayName } from "@draft/api";

/** Where the browser remembers the name the player last used. */
export const DISPLAY_NAME_KEY = "draft-party:display-name";

// Storage can throw (private browsing, blocked storage). The name is only a
// convenience, so failing to read or save it is fine.

export function loadDisplayName(): string {
  try {
    // Saved before invisible characters were refused: clean it so the form doesn't pre-fill a name it will reject.
    return sanitizeDisplayName(localStorage.getItem(DISPLAY_NAME_KEY) ?? "");
  } catch {
    return "";
  }
}

export function saveDisplayName(name: string) {
  try {
    localStorage.setItem(DISPLAY_NAME_KEY, sanitizeDisplayName(name));
  } catch {
    // Not remembered, that's all.
  }
}
