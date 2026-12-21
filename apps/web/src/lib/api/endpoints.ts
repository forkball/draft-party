import type {
  AddArtistRequest,
  AdminArtist,
  AdminArtistsResponse,
  ArtistEditView,
  ArtistSample,
  EditArtistRequest,
  ArtistSuggestionRequest,
  ArtistSuggestionStatus,
  ArtistSuggestionView,
  ArtistSuggestionResponse,
  Ballot,
  BallotResponse,
  CatalogArtist,
  CreateRoomRequest,
  FiltersResponse,
  FinishedRoomSummary,
  AuthResponse,
  ForgotPasswordRequest,
  ResetPasswordRequest,
  SignInRequest,
  SignUpRequest,
  UpdateMeRequest,
  GuestResponse,
  HistoryResponse,
  JoinRoomRequest,
  MeResponse,
  NameLineupResponse,
  ResultsResponse,
  RoomSummary,
  RoomView,
  UpdatePlayerRequest,
  UpdateRoomSettingsRequest,
  UpdateVotingRequest,
  VotesResponse,
  VotingView,
} from "@draft/api";
import { browser } from "$app/env";
import { PUBLIC_API_URL } from "$app/env/public";
import { createApiClient, type ApiClient } from "./client.ts";
import { createGuestSession, type GuestSession } from "./guest.ts";

export { ApiError } from "./client.ts";

let guestSession: GuestSession | undefined;

/** This browser's guest identity. Only in the browser: the server has no guest. */
function guest(): GuestSession {
  guestSession ??= createGuestSession({
    storage: () => localStorage,
    issueToken: async (previous) =>
      (
        await guests(
          createApiClient({ baseUrl: PUBLIC_API_URL, getToken: () => previous }),
        ).create()
      ).token,
  });
  return guestSession;
}

/** The guest token, for the room server's socket. Browser only. */
export const guestToken = () => guest().getToken();

/** Replaces a guest token that the room server rejected. Browser only. */
export const renewGuestToken = () => guest().renewToken();

/** Keeps an account's token after signing in. Browser only. */
export const setAccountToken = (token: string) => guest().setToken(token);

/**
 * An API client for this environment. In `load` functions, pass SvelteKit's `fetch`.
 * In the browser, requests carry the guest token, which is created on first use.
 */
export function apiClient(fetch?: typeof globalThis.fetch): ApiClient {
  if (!browser) return createApiClient({ baseUrl: PUBLIC_API_URL, fetch });
  return createApiClient({
    baseUrl: PUBLIC_API_URL,
    fetch,
    getToken: () => guest().getToken(),
    renewToken: (rejected) => guest().renewToken(rejected),
  });
}

// Typed endpoints. Each names its response type once, here, instead of every
// caller casting `get<T>`. They take a client so tests and `load` functions can
// pass their own.

const path = (code: string) => `/api/rooms/${encodeURIComponent(code)}`;

const guests = (api: ApiClient) => ({
  create: () => api.post<GuestResponse>("/api/guests"),
});

/** Who this browser is, signing up and signing in. */
export const account = (api: ApiClient = apiClient()) => ({
  me: () => api.get<MeResponse>("/api/me"),
  /** Every room this account drafted in, newest first, with how the votes went. Accounts only. */
  history: () => api.get<HistoryResponse>("/api/me/history"),
  update: (body: UpdateMeRequest) => api.patch<MeResponse>("/api/me", body),
  /** Turns this browser's guest into an account. */
  signUp: (body: SignUpRequest) => api.post<AuthResponse>("/api/auth/sign-up", body),
  /** Signs in. The guest token goes along, so the guest's finished rooms move to the account. */
  signIn: (body: SignInRequest) => api.post<AuthResponse>("/api/auth/sign-in", body),
  /** Emails a reset link, if the login names an account. The answer is the same either way. */
  forgotPassword: (body: ForgotPasswordRequest) =>
    api.post<void>("/api/auth/forgot-password", body),
  /** Throws `reset_link_expired` for a link that can't be used. */
  checkReset: (token: string) => api.post<void>("/api/auth/reset-password/check", { token }),
  /** Sets a new password with a reset link, and signs in, like `signIn`. */
  resetPassword: (body: ResetPasswordRequest) =>
    api.post<AuthResponse>("/api/auth/reset-password", body),
});

export const rooms = (api: ApiClient = apiClient()) => ({
  create: (body: CreateRoomRequest) => api.post<RoomView>("/api/rooms", body),
  get: (code: string) => api.get<RoomView>(path(code)),
  /** The rooms this guest is in, most recent first. */
  mine: () => api.get<RoomSummary[]>("/api/me/rooms"),
  /** Public rooms in the lobby with a free seat. */
  lobbies: () => api.get<RoomSummary[]>("/api/lobbies"),
  join: (code: string, body: JoinRoomRequest) => api.post<RoomView>(`${path(code)}/players`, body),
  leave: (code: string) => api.delete<void>(`${path(code)}/players/me`),
  /** Deletes the room. Owner only, in the lobby. */
  delete: (code: string) => api.delete<void>(path(code)),
  /** Says you're ready for the draft to start, or takes it back, and changes your color. Lobby only. */
  updatePlayer: (code: string, body: UpdatePlayerRequest) =>
    api.patch<RoomView>(`${path(code)}/players/me`, body),
  updateSettings: (code: string, body: UpdateRoomSettingsRequest) =>
    api.patch<RoomView>(`${path(code)}/settings`, body),
  /** Every finished lineup. Players-only rooms need a player's token. */
  results: (code: string) => api.get<ResultsResponse>(`${path(code)}/results`),
});

export const voting = (api: ApiClient = apiClient()) => ({
  /** The format, the window, the lineups, and how this guest votes or voted. */
  ballot: (code: string) => api.get<BallotResponse>(`${path(code)}/ballot`),
  /** Casts this guest's ballot: player IDs, best first. Final. */
  submit: (code: string, ranking: string[]) =>
    api.post<Ballot>(`${path(code)}/ballot`, { ranking }),
  /** Says this player won't vote, which shows them the live standings. They can still vote. */
  abstain: (code: string) => api.post<void>(`${path(code)}/abstention`),
  /** The ballot counts, and the tallies when this guest may see them. */
  votes: (code: string) => api.get<VotesResponse>(`${path(code)}/votes`),
  /** This guest's rooms whose vote ended in the past week, most recent first, with who won. */
  finished: () => api.get<FinishedRoomSummary[]>("/api/me/results"),
  /** Owner only, while voting is open. */
  update: (code: string, body: UpdateVotingRequest) =>
    api.patch<VotingView>(`${path(code)}/voting`, body),
  /** Ends voting now. Owner only. */
  close: (code: string) => api.post<VotingView>(`${path(code)}/voting/close`),
  /** Names this player's lineup, or clears its name with `null`. While voting is open. */
  nameLineup: (code: string, lineupName: string | null) =>
    api.patch<NameLineupResponse>(`${path(code)}/lineups/me`, { lineupName }),
});

export const artists = (api: ApiClient = apiClient()) => ({
  /** The catalog, headliners first. */
  list: () => api.get<CatalogArtist[]>("/api/artists"),
  /** Every artist's genres and decades, for the room settings to count pools with. */
  filters: () => api.get<FiltersResponse>("/api/filters"),
  suggest: (body: ArtistSuggestionRequest) =>
    api.post<ArtistSuggestionResponse>("/api/artist-suggestions", body),
  /** The preview of their top track, from Deezer or iTunes. Deezer's links expire within minutes. */
  sample: (id: string) => api.get<ArtistSample>(`/api/artists/${encodeURIComponent(id)}/sample`),
});

/** Reviewing players' submissions, and editing artists. Admins only. */
export const admin = (api: ApiClient = apiClient()) => ({
  suggestions: (status: ArtistSuggestionStatus) =>
    api.get<ArtistSuggestionView[]>(
      `/api/admin/artist-suggestions?${new URLSearchParams({ status })}`,
    ),
  /** `tier` places the artist when accepting a tier change or an addition. */
  setStatus: (id: string, status: ArtistSuggestionStatus, tier?: number) =>
    api.patch<void>(`/api/admin/artist-suggestions/${encodeURIComponent(id)}`, {
      status,
      ...(tier !== undefined && { tier }),
    }),
  /** Every artist, in the catalog or not, and the genres to pick from. */
  artists: () => api.get<AdminArtistsResponse>("/api/admin/artists"),
  /** An artist's edits, newest first. */
  artistEdits: (id: string) =>
    api.get<ArtistEditView[]>(`/api/admin/artists/${encodeURIComponent(id)}/edits`),
  editArtist: (id: string, body: EditArtistRequest) =>
    api.patch<AdminArtist>(`/api/admin/artists/${encodeURIComponent(id)}`, body),
  addArtist: (body: AddArtistRequest) => api.post<AdminArtist>("/api/admin/artists", body),
});
