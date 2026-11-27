import { RoomCodeSchema } from "@draft/api";
import { resolve } from "$app/paths";

/**
 * The room a player came to save, from `?room=` on sign-up or sign-in. Only a
 * room code, never a path, so the link can't send anyone off the site.
 */
export function returnRoom(url: { searchParams: Pick<URLSearchParams, "get"> }): string | null {
  const parsed = RoomCodeSchema.safeParse(url.searchParams.get("room"));
  return parsed.success ? parsed.data : null;
}

/** Where to go after signing up or in: back to that room's vote page, or home. */
export function afterSignIn(room: string | null): string {
  return room ? resolve("/vote/[code]", { code: room }) : resolve("/");
}

/** Sign-up or sign-in, keeping the room to go back to. */
export function authPage(page: "/sign-up" | "/sign-in", room: string | null): string {
  return room ? `${resolve(page)}?room=${encodeURIComponent(room)}` : resolve(page);
}
