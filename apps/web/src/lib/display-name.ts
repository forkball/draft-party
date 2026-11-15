/** Where the browser remembers the name the player last used. */
export const DISPLAY_NAME_KEY = "draft-party:display-name";

// Storage can throw (private browsing, blocked storage). The name is only a
// convenience, so failing to read or save it is fine.

export function loadDisplayName(): string {
  try {
    return localStorage.getItem(DISPLAY_NAME_KEY) ?? "";
  } catch {
    return "";
  }
}

export function saveDisplayName(name: string) {
  try {
    localStorage.setItem(DISPLAY_NAME_KEY, name.trim());
  } catch {
    // Not remembered, that's all.
  }
}
