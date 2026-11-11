import type { RoomSummary } from "./rooms.ts";

// Placeholder data for the home page until the room API exists (#10).
// #15 replaces these with GET /api/me/rooms and GET /api/lobbies.

export const sampleYourRooms: RoomSummary[] = [
  { code: "K7MPQ2", status: "lobby", players: 2, maxPlayers: 4, isOwner: true },
  { code: "BX4TRN", status: "drafting", players: 3, maxPlayers: 4 },
  { code: "H9WCZD", status: "voting", players: 4, maxPlayers: 4 },
];

export const sampleOpenLobbies: RoomSummary[] = [
  { code: "Q3VNJ8", status: "lobby", players: 1, maxPlayers: 4 },
  { code: "MT6RYE", status: "lobby", players: 3, maxPlayers: 4 },
];
