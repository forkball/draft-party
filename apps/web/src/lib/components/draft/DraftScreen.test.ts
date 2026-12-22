import type { ArtistSample } from "@draft/api";
import { render, screen, waitFor, within } from "@testing-library/svelte";
import { flushSync } from "svelte";
import { afterEach, expect, test, vi } from "vitest";
import { LOT_BREAK_MS } from "@draft/game";
import { describeUpdate } from "#lib/draft/feedback.ts";
import { ARTISTS, SCENARIOS, viewOf, type ScenarioName } from "#lib/fixtures/draft.ts";
import { BID_REASONS } from "#lib/draft/messages.ts";
import { samplePlayer } from "#lib/samples/player.svelte.ts";
import DraftScreen from "./DraftScreen.svelte";

// The shared sample player, with a fake Deezer and a fake audio element.
const audio = { src: "", onended: null, play: vi.fn(async () => {}), pause: vi.fn() };
vi.mock("#lib/samples/player.svelte.ts", async (importOriginal) => {
  const original = await importOriginal<typeof import("#lib/samples/player.svelte.ts")>();
  const { SamplePlayer } = original;
  const samplePlayer = new SamplePlayer({
    load: vi.fn(async (id): Promise<ArtistSample> => ({
      previewUrl: `https://cdnt-preview.dzcdn.net/${id}.mp3`,
      track: "Top Track",
      trackUrl: "https://www.deezer.com/track/1",
      source: "deezer",
      next: [],
    })),
    createAudio: () => audio as unknown as HTMLAudioElement,
  });
  return { ...original, samplePlayer };
});

afterEach(() => {
  vi.useRealTimers();
  samplePlayer.setAutoplay(false);
  samplePlayer.stop();
});

/** Renders a scenario on its viewer's screen, at the moment it was built. */
function renderScenario(name: ScenarioName, genres?: ("pop" | "indie")[], { sound = true } = {}) {
  const { build, viewer } = SCENARIOS[name];
  const { state, now, before, events } = build();
  vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval", "setTimeout"] });
  vi.setSystemTime(now);
  const actions = {
    setOffer: vi.fn(),
    open: vi.fn(),
    bid: vi.fn(),
    pass: vi.fn(),
    skip: vi.fn(),
  };
  const rendered = render(DraftScreen, {
    view: viewOf(state, viewer),
    artists: ARTISTS,
    you: viewer,
    serverOffset: 0,
    actions,
    feedback: { id: 1, ...describeUpdate(viewOf(before, viewer), events, viewer, ARTISTS) },
    votingHref: "/vote/K7MPQ2",
    genres,
    sound,
  });
  return { state, actions, rerender: rendered.rerender };
}

const bidButtons = () =>
  screen.queryAllByRole<HTMLButtonElement>("button", { name: /^Bid( \$\d+)?$/ });
const lot = () => screen.getByRole("region", { name: "Up for auction" });

test("opener during opening: the offer field and Open, no bidding", () => {
  const { state } = renderScenario("Opener during opening");

  expect(within(lot()).getByText(ARTISTS[state.lot!.artistId]!.name)).toBeTruthy();
  // The tier, on the round, not the badge on the player who opens.
  expect(within(lot()).getByRole("button", { name: "Opener round, lot 1 of 6" })).toBeTruthy();
  expect(within(lot()).queryByText("You open")).toBeNull();
  expect(screen.getByLabelText("Your opening offer")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Open at $1" })).toBeTruthy();
  expect(screen.getByRole("timer").textContent).toBe("12s");
  expect(bidButtons()).toHaveLength(0);
});

test("the draft settings say which genres the room drafts from", () => {
  renderScenario("Waiting for the opener", ["pop", "indie"]);
  const settings = within(screen.getByRole("region", { name: "Draft settings" }));
  expect(
    within(settings.getByRole("list", { name: "Genres" }))
      .getAllByRole("listitem")
      .map((item) => item.textContent?.trim()),
  ).toEqual(["Pop", "Indie"]);
  // Starting cash is on the player cards already.
  expect(settings.queryByText("Budget")).toBeNull();
});

test("the draft settings say when the room drafts from every genre", () => {
  renderScenario("Waiting for the opener", []);
  expect(screen.getByRole("list", { name: "Genres" }).textContent?.trim()).toBe("Any genre");
});

test("another player waits for the opener", () => {
  renderScenario("Waiting for the opener");

  expect(within(lot()).getByText("Waiting for Ana's opening offer.")).toBeTruthy();
  expect(screen.queryByLabelText("Your opening offer")).toBeNull();
  expect(bidButtons()).toHaveLength(0);
});

test("after a skip, everyone else can bid from $1, with no high bid shown", () => {
  renderScenario("Bidding after a skip");

  expect(within(lot()).getByText("No bids yet. Bidding starts at $1.")).toBeTruthy();
  expect(within(lot()).queryByText("High bid")).toBeNull();
  expect(screen.queryByLabelText("Your opening offer")).toBeNull();
  expect(screen.getByRole<HTMLButtonElement>("button", { name: "Bid $1" }).disabled).toBe(false);
  expect(screen.getByRole<HTMLButtonElement>("button", { name: "Pass" }).disabled).toBe(false);
});

test("someone else's skip flashes that bidding has started", () => {
  renderScenario("Bidding after a skip");
  // The announcer says it too; this is the toast.
  const toast = () =>
    screen.queryByText("Ana skipped. Bidding starts at $1.", {
      ignore: "script, style, [data-testid=announcer]",
    });

  expect(toast()).toBeTruthy();

  vi.advanceTimersByTime(3000);
  flushSync();
  expect(toast()).toBeNull();
});

test("bidding: the high bid, and a bid $1 over it", () => {
  renderScenario("Bidding");

  // Labelled, so it isn't taken for a budget. Who holds it is for screen readers, and the crown
  // for everyone else.
  const highBid = within(lot()).getByText("High bid").parentElement!;
  expect(highBid.textContent?.replace(/\s+/g, " ")).toMatch(/\$3 High bid, Ana/);
  expect(
    bidButtons().map((button) => [button.getAttribute("aria-label"), button.disabled]),
  ).toEqual([["Bid $4", false]]);
  expect(screen.getByTestId("announcer").textContent?.trim()).toBe("Ana opened at $3.");
});

test("holding the high bid: no bidding against yourself", () => {
  renderScenario("Holding the high bid");

  expect(bidButtons().every((button) => button.disabled)).toBe(true);
  expect(bidButtons()[0]!.title).toBe(BID_REASONS.already_high_bidder);
  const strip = screen.getByRole("list", { name: "Players, in draft order" });
  expect(within(strip).getAllByRole("listitem")[0]!.textContent).toMatch(
    /Ana\s*\(you\).*high bid/i,
  );
});

test("outbid: it flashes, it's announced, and you can bid again", () => {
  renderScenario("Outbid");

  expect(screen.getByText("Outbid!")).toBeTruthy();
  expect(screen.getByTestId("announcer").textContent?.trim()).toBe("Ben bid $6.");
  expect(bidButtons()[0]!.disabled).toBe(false);

  vi.advanceTimersByTime(3000);
  flushSync();
  expect(screen.queryByText("Outbid!")).toBeNull();
});

test("an update after an outbid doesn't keep the flash up", async () => {
  const { rerender } = renderScenario("Outbid");
  await rerender({ feedback: { id: 2, announcements: ["Cal bid $7."], outbid: false } });
  expect(screen.getByText("Outbid!")).toBeTruthy();

  vi.advanceTimersByTime(3000);
  flushSync();
  expect(screen.queryByText("Outbid!")).toBeNull();
});

test("the break between lots counts down to the next artist", () => {
  renderScenario("Break between lots");

  const region = screen.getByRole("region", { name: "Between artists" });
  expect(within(region).getByText(/^Ben won .* for \$6\.$/)).toBeTruthy();
  // The fixture is a second into the break.
  expect(screen.getByRole("timer").textContent).toBe(`${LOT_BREAK_MS / 1000 - 1}s`);
  expect(bidButtons()).toHaveLength(0);
});

test("broke: every bid is over budget, and it says how you can still win", () => {
  renderScenario("Broke");

  expect(screen.getByText(/You're out of money/)).toBeTruthy();
  expect(bidButtons().every((button) => button.disabled)).toBe(true);
  expect(bidButtons()[0]!.title).toBe(BID_REASONS.over_budget);
});

test("your budget shows above the controls while the opening offer is due", () => {
  renderScenario("Waiting for the opener");
  expect(screen.getByTestId("your-budget").textContent).toMatch(/You have\s*\$30/);
});

test("while bidding, the bid control says what you'd have left instead", () => {
  renderScenario("Bidding");
  expect(screen.queryByTestId("your-budget")).toBeNull();
  expect(screen.getByTestId("amount-left").textContent).toBe("$26 left");
});

test("broke: the bid control says you can't beat the high bid, and what you have", () => {
  renderScenario("Broke");
  expect(screen.getByTestId("amount-status").textContent).toMatch("Can't beat $2");
  expect(screen.getByTestId("amount-left").textContent).toBe("$0 left");
});

test("your budget isn't shown once your lineup is full", () => {
  renderScenario("Full lineup");
  expect(screen.queryByTestId("your-budget")).toBeNull();
});

test("full lineup: watching, with no bid controls", () => {
  renderScenario("Full lineup");

  expect(screen.getByText(/Your lineup is full/)).toBeTruthy();
  expect(bidButtons()).toHaveLength(0);
  expect(screen.getByRole("heading", { name: "Your lineup (5/5)" })).toBeTruthy();
  expect(screen.queryByText("Open slot")).toBeNull();
});

test("draft complete: a link to name your festival, which comes before voting, and the billed lineup", () => {
  const { state } = renderScenario("Draft complete");

  expect(screen.getByRole("heading", { name: "The draft is over" })).toBeTruthy();
  expect(screen.getByRole("link", { name: "Name your festival" }).getAttribute("href")).toBe(
    "/vote/K7MPQ2",
  );
  // Each player won one artist per tier, billed headliner first.
  const items = within(screen.getByRole("list", { name: "Your lineup" })).getAllByRole("listitem");
  expect(items.map((item) => item.querySelector("span")?.textContent)).toEqual([
    "Headliner",
    "Sub-headliner",
    "Mid-card",
    "Undercard",
    "Opener",
  ]);
  expect(state.phase).toBe("complete");
});

test("plays a sample of the artist up for auction, and stops it when they're gone", async () => {
  const { state, rerender } = renderScenario("Waiting for the opener");
  const name = ARTISTS[state.lot!.artistId]!.name;
  within(lot())
    .getByRole("button", { name: `Play a sample of ${name}` })
    .click();
  await waitFor(() => expect(within(lot()).getByRole("status").textContent).toMatch(/Top Track/));
  expect(samplePlayer.current).toBe(state.lot!.artistId);

  await rerender({
    view: { ...viewOf(state, SCENARIOS["Waiting for the opener"].viewer), lot: null },
  });
  expect(samplePlayer.current).toBeNull();
});

test("in a room with a shared display, the phone plays nothing and offers no sample", async () => {
  samplePlayer.setAutoplay(true);
  renderScenario("Waiting for the opener", undefined, { sound: false });

  expect(within(lot()).queryByRole("button", { name: /Play a sample/ })).toBeNull();
  expect(screen.queryByRole("checkbox", { name: /Play a sample of each artist/ })).toBeNull();
  expect(screen.getByText("The room's shared display plays each artist.")).toBeTruthy();
  flushSync();
  expect(samplePlayer.current).toBeNull();
});

test("with auto-play on, each artist's sample starts as they come up", async () => {
  const { state } = renderScenario("Waiting for the opener");
  const toggle = screen.getByRole("checkbox", { name: /Play a sample of each artist/ });
  expect((toggle as HTMLInputElement).checked).toBe(false);
  expect(samplePlayer.current).toBeNull();

  toggle.click();
  flushSync();
  expect(samplePlayer.autoplay).toBe(true);
  await waitFor(() => expect(samplePlayer.playing).toBe(true));
  expect(samplePlayer.current).toBe(state.lot!.artistId);
});
