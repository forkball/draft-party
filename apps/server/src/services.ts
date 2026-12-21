import {
  createPasswordResetService,
  type PasswordResetService,
} from "./accounts/password-reset.ts";
import { createAccountService, type AccountService } from "./accounts/service.ts";
import { createArtistAdminService, type ArtistAdminService } from "./artists/admin.ts";
import { createCatalog, type Catalog } from "./artists/catalog.ts";
import { createArtistLookup, type LookUpArtist } from "./artists/lookup.ts";
import { MUSICBRAINZ_GAP_MS, spaced } from "@draft/catalog/spaced";
import {
  createArtistYears,
  createYearsLookup,
  type ArtistYears,
  type LookUpYears,
} from "./artists/years.ts";
import { createSampleService, type SampleService } from "./artists/samples.ts";
import { createArtistService, type ArtistService } from "./artists/service.ts";
import { YamlCatalogSource, type CatalogSource } from "@draft/catalog";
import { createGuestTokens, type GuestTokens } from "./auth/guest-token.ts";
import type { Config } from "./config.ts";
import { createPool, type Pool } from "./db/pool.ts";
import { createHistoryService, type HistoryService } from "./history/service.ts";
import type { LiveRooms } from "./live/registry.ts";
import { realScheduler, type Scheduler } from "./live/room.ts";
import { createDraftStore, type DraftStore } from "./live/store.ts";
import { createOriginCheck } from "./origins.ts";
import { createMailer, type SendMail } from "./shared/mail.ts";
import { RoomEvents } from "./shared/room-events.ts";
import { createResultsService, type ResultsService } from "./results/service.ts";
import { createRoomService, type RoomService } from "./rooms/service.ts";
import { createVotingService, type VotingService } from "./voting/service.ts";

/**
 * Everything the API is made of, independent of how it's reached. The HTTP app
 * (`http/`) and the room server (`socket/`) both take these, so neither creates
 * its own copy of the pool or the room service. Nothing here imports Fastify.
 */
export interface Services {
  config: Config;
  /** Epoch milliseconds. Tests pass a fake one. */
  clock: () => number;
  /** Runs the draft countdowns. Tests pass a fake one, with the clock. */
  scheduler: Scheduler;
  db: Pool;
  tokens: GuestTokens;
  /** Signing up, signing in, and players' accounts. */
  accounts: AccountService;
  /** Emailing "Forgot your password?" links. */
  passwordResets: PasswordResetService;
  /** Whether a browser on this origin may call the API: CORS, and the socket handshake. */
  isAllowedOrigin: (origin: string | undefined) => boolean;
  /** The artists drafts start from: the `artists` table, kept up to date with `artists.yml`. */
  catalog: Catalog;
  /** The catalog as players browse it, and their suggestions for it. */
  artists: ArtistService;
  /** Admins editing artists directly. */
  artistAdmin: ArtistAdminService;
  /** Looks up the years of artists admins add, in the background. */
  artistYears: ArtistYears;
  /** Samples of artists, from Deezer or iTunes. */
  samples: SampleService;
  rooms: RoomService;
  /** The finished lineups, and the names players give them. */
  results: ResultsService;
  /** Ballots, tallies and the owner's voting controls, once a draft has finished. */
  voting: VotingService;
  /** A signed-in player's drafts, and how their votes went. */
  history: HistoryService;
  /** `roomChanged` after joins, leaves, settings changes and voting changes, and `votesChanged` after ballots, abstentions, voting changes and lineup names. */
  roomEvents: RoomEvents;
  /** The drafts running on this machine, by room code. */
  liveRooms: LiveRooms;
  /** Where live drafts save each change. */
  draftStore: DraftStore;
  /** Releases what the services hold. Call once whatever uses them has stopped. */
  close(): Promise<void>;
}

export interface ServiceOptions {
  clock?: () => number;
  scheduler?: Scheduler;
  /** The import the catalog is kept up to date with. Tests pass a small one. */
  catalog?: CatalogSource;
  /** How samples reach Deezer. Tests pass a fake one. */
  deezerFetch?: typeof fetch;
  /** How samples reach iTunes. Tests pass a fake one. */
  itunesFetch?: typeof fetch;
  /** Looks up artists admins add, on Last.fm and Deezer. Tests pass a fake one. */
  lookUpArtist?: LookUpArtist;
  /** Looks up their years, on Deezer and MusicBrainz. Tests pass a fake one. */
  lookUpYears?: LookUpYears;
  /** Sends email. Tests pass a fake one. */
  sendMail?: SendMail;
}

/** MusicBrainz requests from every lookup, spaced under its limit together. */
const musicbrainz = spaced(MUSICBRAINZ_GAP_MS);

export function createServices(
  config: Config,
  {
    clock = Date.now,
    scheduler = realScheduler,
    catalog: source = new YamlCatalogSource(config.catalogPath),
    deezerFetch = fetch,
    itunesFetch = fetch,
    lookUpArtist = createArtistLookup({ apiKey: config.lastfmApiKey, musicbrainz }),
    lookUpYears = createYearsLookup({ musicbrainz }),
    sendMail,
  }: ServiceOptions = {},
): Services {
  // The pool connects lazily, so the API starts even while the database is down.
  const db = createPool(config.databaseUrl);
  const catalog = createCatalog({ source, db });
  const roomEvents = new RoomEvents();
  const artistYears = createArtistYears({ db, catalog, lookUp: lookUpYears });
  return {
    config,
    clock,
    scheduler,
    db,
    tokens: createGuestTokens(config.guestTokenSecret, clock),
    accounts: createAccountService({ db, events: roomEvents, clock }),
    passwordResets: createPasswordResetService({
      db,
      clock,
      webUrl: config.webUrl,
      send:
        sendMail ??
        createMailer({
          apiKey: config.resendApiKey,
          from: config.mailFrom,
          nodeEnv: config.nodeEnv,
        }),
    }),
    isAllowedOrigin: createOriginCheck(config),
    catalog,
    artists: createArtistService({ db, catalog, lookUp: lookUpArtist }),
    artistAdmin: createArtistAdminService({ db, catalog, lookUp: lookUpArtist }),
    artistYears,
    samples: createSampleService({
      db,
      catalog,
      clock,
      source: config.sampleSource,
      deezerFetch,
      itunesFetch,
    }),
    rooms: createRoomService({
      db,
      events: roomEvents,
      catalog,
      clock,
      lotBreakMs: config.lotBreakMs,
    }),
    voting: createVotingService({ db, events: roomEvents, clock }),
    results: createResultsService({ db, events: roomEvents, clock }),
    history: createHistoryService({ db, clock }),
    roomEvents,
    liveRooms: new Map(),
    draftStore: createDraftStore(db),
    async close() {
      await artistYears.stop();
      await db.end();
    },
  };
}
