import { REVEAL_DELAY_MS } from "@card-32/protocol";
import { DndContext } from "@dnd-kit/core";
import { render, act as rtlAct, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, bidAll, newMatch, roomView } from "../../test/fixtures";
import { seatInfos } from "./model";
import { TrickArea, trickTimeline } from "./TrickArea";

const allowedDelays: number[] = [];
for (let ms = REVEAL_DELAY_MS.min; ms <= REVEAL_DELAY_MS.max; ms += REVEAL_DELAY_MS.step) {
  allowedDelays.push(ms);
}

describe("trickTimeline", () => {
  it.each(allowedDelays)("fits the whole finish into a %i ms reveal", (revealDelayMs) => {
    const { gatherAt, collectAt } = trickTimeline(revealDelayMs);
    expect(gatherAt).toBeGreaterThanOrEqual(420); // after the flip
    expect(collectAt).toBeGreaterThanOrEqual(gatherAt + 300); // after the gather
    expect(collectAt + 280).toBeLessThanOrEqual(revealDelayMs); // before the next trick
  });

  it("leaves the revealed cards on show longer when the room allows more time", () => {
    expect(trickTimeline(5000).gatherAt).toBeGreaterThan(trickTimeline(2000).gatherAt);
  });
});

/** A view of a match with a trick on the table: complete (4 cards) or in progress. */
function tableView(cardsPlayed: number) {
  let state = bidAll(newMatch());
  for (let i = 0; i < cardsPlayed; i += 1) {
    state = act(state, { type: "play", card: state.hands[state.turn][0] as number });
  }
  const room = roomView(state.seats[0], { match: state });
  if (!room.match) throw new Error("expected a match");
  return { match: room.match, seats: seatInfos(room, room.match) };
}

const renderTable = (cardsPlayed: number) =>
  render(
    <DndContext>
      <TrickArea {...tableView(cardsPlayed)} canDrop={false} revealDelayMs={2000} />
    </DndContext>,
  );

describe("TrickArea while a trick is played", () => {
  it("keeps a place for each player who still has to play", () => {
    renderTable(1);
    expect(screen.getAllByText("Face-down card")).toHaveLength(1);
    // Three empty places: two named opponents and yours, unless you already played.
    const table = screen.getByRole("region", { name: "Cards on the table" });
    expect(table.querySelectorAll("[aria-hidden].border-dashed")).toHaveLength(3);
  });
});

describe("TrickArea finishing a trick", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("reveals the cards, gathers them onto the winning card, then collects them", () => {
    vi.useFakeTimers();
    renderTable(4);
    const table = screen.getByLabelText("Cards on the table");
    const { gatherAt, collectAt } = trickTimeline(2000);

    expect(table).toHaveAttribute("data-stage", "reveal");
    rtlAct(() => {
      vi.advanceTimersByTime(gatherAt);
    });
    expect(table).toHaveAttribute("data-stage", "gather");
    rtlAct(() => {
      vi.advanceTimersByTime(collectAt - gatherAt);
    });
    expect(table).toHaveAttribute("data-stage", "collect");
  });

  it("does not animate a trick that is still being played", () => {
    vi.useFakeTimers();
    renderTable(2);
    const table = screen.getByLabelText("Cards on the table");
    rtlAct(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(table).not.toHaveAttribute("data-stage");
  });
});
