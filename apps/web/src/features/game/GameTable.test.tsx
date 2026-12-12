import { advance, type MatchState, seededRng } from "@card-32/engine";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, bidAll, newMatch, roomView, turnPlayer } from "../../test/fixtures";
import { GameTable } from "./GameTable";

vi.mock("../../net/actions", () => ({
  play: vi.fn(() => Promise.resolve(null)),
  bid: vi.fn(() => Promise.resolve(null)),
  startMatch: vi.fn(() => Promise.resolve(null)),
}));
const actions = await import("../../net/actions");

beforeEach(() => {
  vi.mocked(actions.play).mockClear();
  vi.mocked(actions.bid).mockClear();
});

function renderTable(viewer: string, match: MatchState) {
  const room = roomView(viewer, { match });
  if (!room.match) throw new Error("no match");
  render(<GameTable room={room} match={room.match} onDismissResults={() => {}} />);
  return room.match;
}

const handCards = () =>
  within(screen.getByRole("list", { name: "Your cards" })).getAllByRole("button");

describe("GameTable", () => {
  it("shows only your own cards, and card counts for everyone else", () => {
    const state = bidAll(newMatch());
    const viewer = state.seats.find((p) => p !== turnPlayer(state)) as string;
    const view = renderTable(viewer, state);

    expect(handCards().map((b) => b.getAttribute("aria-label"))).toEqual(
      view.you.hand.map((c) => `Card ${c}`),
    );
    expect(screen.getAllByLabelText("8 cards")).toHaveLength(3);
  });

  it("disables your cards when it's not your turn", () => {
    const state = bidAll(newMatch());
    const viewer = state.seats.find((p) => p !== turnPlayer(state)) as string;
    renderTable(viewer, state);
    for (const card of handCards()) expect(card).toBeDisabled();
    expect(screen.getByText(/is playing\.$/)).toBeInTheDocument();
  });

  it("plays a card when you tap it twice", async () => {
    const user = userEvent.setup();
    const state = bidAll(newMatch());
    const view = renderTable(turnPlayer(state), state);
    const card = view.you.hand[2] as number;

    await user.click(screen.getByRole("button", { name: `Card ${card}` }));
    expect(actions.play).not.toHaveBeenCalled();
    // The picked card and the confirm button both play it.
    expect(screen.getAllByRole("button", { name: `Play ${card}` })).toHaveLength(2);

    await user.click(screen.getByRole("button", { name: `Play ${card}`, pressed: true }));
    expect(actions.play).toHaveBeenCalledWith(card);
  });

  it("asks for your bid when it's your turn to bid, and sends it", async () => {
    const user = userEvent.setup();
    const state = newMatch();
    renderTable(turnPlayer(state), state);

    // The table stays in view: it says nobody has bid and that you bid first.
    expect(
      screen.getByText(/^No bids yet\. You bid next, then \w+, then \w+, then \w+\.$/),
    ).toBeInTheDocument();
    const panel = screen.getByRole("region", { name: "How many tricks will you win?" });
    expect(within(panel).getByRole("button", { name: "Pick a number" })).toBeDisabled();

    await user.click(within(panel).getByRole("radio", { name: /^3/ }));
    expect(within(panel).getByText(/The table would then total 3 of 8\./)).toBeInTheDocument();
    await user.click(within(panel).getByRole("button", { name: "Bid 3" }));
    expect(actions.bid).toHaveBeenCalledWith(3);
  });

  it("shows other players the bids so far while someone else bids", () => {
    const state = act(newMatch(), { type: "bid", value: 2 });
    const viewer = state.seats.find((p) => p !== turnPlayer(state)) as string;
    renderTable(viewer, state);
    expect(screen.queryByRole("region", { name: "How many tricks will you win?" })).toBeNull();
    expect(screen.getByText("Bids so far")).toBeInTheDocument();
    expect(screen.getByText(/^\w+ bid 2\. /)).toBeInTheDocument();
  });

  it("keeps played cards face down until the fourth card is played", () => {
    let state = bidAll(newMatch());
    const played: number[] = [];
    for (let i = 0; i < 3; i += 1) {
      const card = state.hands[state.turn][0] as number;
      played.push(card);
      state = act(state, { type: "play", card });
    }
    renderTable(state.seats[0], state);

    const table = screen.getByLabelText("Cards on the table");
    expect(within(table).getAllByText("Face-down card")).toHaveLength(3);
    for (const card of played) expect(within(table).queryByText(String(card))).toBeNull();
  });

  it("shows the cards on the table and the trick winner", () => {
    let state = bidAll(newMatch());
    for (let i = 0; i < 4; i += 1)
      state = act(state, { type: "play", card: state.hands[state.turn][0] as number });
    renderTable(state.seats[0], state);

    const table = screen.getByLabelText("Cards on the table");
    for (const play of state.trick.plays) {
      expect(within(table).getAllByText(String(play.card)).length).toBeGreaterThan(0);
    }
    expect(screen.getByText(/^(You take|\w+ takes) the trick\.$/)).toBeInTheDocument();
  });

  it("shows final standings when the match is over", () => {
    let state = newMatch();
    while (state.phase !== "matchComplete") {
      if (state.phase === "bidding") state = act(state, { type: "bid", value: 1 });
      else if (state.phase === "playing")
        state = act(state, { type: "play", card: state.hands[state.turn][0] as number });
      else state = { ...state, ...advanceForTest(state) };
    }
    renderTable(state.seats[0], state);
    const standings = screen.getByRole("region", { name: "Final standings" });
    expect(within(standings).getByRole("heading", { level: 2 })).toHaveTextContent(
      /(wins|tie) with -?\d+ points?$/,
    );
    // One row per player, one column per hand, then the total.
    expect(
      within(standings)
        .getAllByRole("columnheader")
        .map((th) => th.textContent),
    ).toEqual(["Player", "Hand 1", "Hand 2", "Total"]);
    expect(within(standings).getAllByRole("row")).toHaveLength(5);
    expect(within(standings).getByRole("button", { name: "Play again" })).toBeInTheDocument();
  });
});

const rng = seededRng(9);
function advanceForTest(state: Parameters<typeof advance>[0]) {
  return advance(state, rng);
}
