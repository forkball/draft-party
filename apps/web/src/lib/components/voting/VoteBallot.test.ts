import type { BallotLineup } from "@draft/api";
import { render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { describe, expect, test, vi } from "vitest";
import VoteBallot from "./VoteBallot.svelte";

describe("top picks", () => {
  // Ana's ballot in a room of 5: everyone but her.
  const candidates: BallotLineup[] = ["Ben", "Cal", "Dee", "Eve"].map((name) => ({
    playerId: name.toLowerCase(),
    displayName: name,
    color: null,
    lineupName: null,
  }));

  function show() {
    const submit = vi.fn(async (ranking: string[]) => ({ ranking, createdAt: "x" }));
    render(VoteBallot, {
      format: "top_picks",
      voterKind: "player",
      candidates,
      own: "ana",
      submit,
      onvoted: () => {},
    });
    return submit;
  }

  const rows = () =>
    within(screen.getByRole("list", { name: "Your top 3" }))
      .getAllByRole("listitem")
      .map((row) => row.textContent?.replace(/\s+/g, " ").trim());

  test("a voter taps three lineups in order, and can take one off", async () => {
    const user = userEvent.setup();
    const submit = show();
    const vote = screen.getByRole("button", { name: "Vote" });
    expect(screen.getByText(/Tap your top 3 in order, best first\. 3 picks to go\./)).toBeTruthy();
    expect(vote.hasAttribute("disabled")).toBe(true);

    await user.click(screen.getByRole("button", { name: "Pick Dee" }));
    await user.click(screen.getByRole("button", { name: "Pick Ben" }));
    await user.click(screen.getByRole("button", { name: "Pick Eve" }));
    // The rows stay put; each pick shows its place and what it's worth.
    expect(rows()).toEqual(["2 Ben 2 pts", "Cal", "1 Dee 3 pts", "3 Eve 1 pt"]);
    expect(screen.getByText(/Your top 3 are in/)).toBeTruthy();
    // A fourth has to wait for a pick to come off.
    expect(screen.getByRole("button", { name: "Pick Cal" }).hasAttribute("disabled")).toBe(true);

    // Taking Dee off moves Ben and Eve up.
    await user.click(screen.getByRole("button", { name: "Dee, your 1st pick" }));
    expect(rows()).toEqual(["1 Ben 3 pts", "Cal", "Dee", "2 Eve 2 pts"]);
    expect(vote.hasAttribute("disabled")).toBe(true);
    expect(screen.getAllByRole("status").map((status) => status.textContent)).toContainEqual(
      "Dee taken off your picks",
    );

    await user.click(screen.getByRole("button", { name: "Pick Cal" }));
    await user.click(vote);
    expect(screen.getByRole("group", { name: "Confirm your vote" }).textContent).toMatch(
      /Your top 3:\s+1\. Ben, 2\. Eve, 3\. Cal\./,
    );
    await user.click(screen.getByRole("button", { name: "Confirm vote" }));
    expect(submit).toHaveBeenCalledWith(["ben", "eve", "cal"]);
  });

  test("going back from confirming keeps the picks", async () => {
    const user = userEvent.setup();
    show();
    for (const name of ["Cal", "Ben", "Dee"]) {
      await user.click(screen.getByRole("button", { name: `Pick ${name}` }));
    }
    await user.click(screen.getByRole("button", { name: "Vote" }));
    await user.click(screen.getByRole("button", { name: "Go back" }));
    expect(rows()).toEqual(["2 Ben 2 pts", "1 Cal 3 pts", "3 Dee 1 pt", "Eve"]);
  });
});
