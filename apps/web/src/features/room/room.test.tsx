import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useGame } from "../../store/gameStore";
import { roomView } from "../../test/fixtures";
import { JoinRequests } from "./JoinRequests";
import { WaitingRoom } from "./WaitingRoom";

vi.mock("../../net/actions", () => ({
  kick: vi.fn(() => Promise.resolve(null)),
  startMatch: vi.fn(() => Promise.resolve(null)),
  respondJoin: vi.fn(() => Promise.resolve(null)),
  updateSettings: vi.fn(() => Promise.resolve({})),
}));
const actions = await import("../../net/actions");

beforeEach(() => {
  vi.clearAllMocks();
});

describe("WaitingRoom", () => {
  it("shows open seats and how many players are still needed", () => {
    render(<WaitingRoom room={roomView("p-alice", { members: 2 })} playerId="p-alice" />);
    expect(screen.getAllByText("Open seat")).toHaveLength(2);
    expect(screen.getByText(/2 more players needed/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Start match" })).toBeDisabled();
  });

  it("lets the host start when four connected players are seated", async () => {
    const user = userEvent.setup();
    render(<WaitingRoom room={roomView("p-alice")} playerId="p-alice" />);
    await user.click(screen.getByRole("button", { name: "Start match" }));
    expect(actions.startMatch).toHaveBeenCalled();
  });

  it("keeps Start disabled while someone is reconnecting", () => {
    render(
      <WaitingRoom room={roomView("p-alice", { disconnected: ["p-dave"] })} playerId="p-alice" />,
    );
    expect(screen.getByRole("button", { name: "Start match" })).toBeDisabled();
    expect(screen.getByText("Waiting for everyone to reconnect.")).toBeInTheDocument();
  });

  it("lets the host remove a player, but not themselves", async () => {
    const user = userEvent.setup();
    render(<WaitingRoom room={roomView("p-alice")} playerId="p-alice" />);
    expect(screen.queryByRole("button", { name: "Remove alice" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Remove bob" }));
    expect(actions.kick).toHaveBeenCalledWith("p-bob");
  });

  it("gives other players no host controls", () => {
    render(<WaitingRoom room={roomView("p-bob")} playerId="p-bob" />);
    expect(screen.queryByRole("button", { name: "Start match" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Remove/ })).not.toBeInTheDocument();
    expect(screen.getByText("Everyone is here. Waiting for alice to start.")).toBeInTheDocument();
  });
});

describe("JoinRequests", () => {
  it("lets the host answer each request", async () => {
    const user = userEvent.setup();
    useGame.setState({
      joinRequests: [
        {
          requestId: "r1",
          nickname: "erin",
          expiresAt: new Date(Date.now() + 20_000).toISOString(),
        },
      ],
    });
    render(<JoinRequests />);
    expect(screen.getByText(/wants to join/)).toHaveTextContent("erin wants to join.");
    expect(screen.getByText(/Declined automatically in 2\ds/)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Let in" }));
    expect(actions.respondJoin).toHaveBeenCalledWith("r1", true);
  });
});
