import { render, screen, within } from "@testing-library/react";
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
  useGame.setState({ joinRequests: [] });
});

const request = (requestId: string, nickname: string) => ({
  requestId,
  nickname,
  expiresAt: new Date(Date.now() + 20_000).toISOString(),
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
    expect(screen.getByText("Only the host can change these.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "More hands" })).toBeDisabled();
    expect(screen.getByRole("switch", { name: /Show in the open rooms list/ })).toBeDisabled();
  });

  it("saves each setting as soon as the host changes it", async () => {
    const user = userEvent.setup();
    render(<WaitingRoom room={roomView("p-alice", { members: 2 })} playerId="p-alice" />);
    expect(screen.getByRole("status", { name: "5 hands per match" })).toHaveTextContent("5");

    await user.click(screen.getByRole("button", { name: "Fewer hands" }));
    expect(actions.updateSettings).toHaveBeenCalledWith({ handsPerMatch: 4 });
    await user.click(screen.getByRole("radio", { name: "1s" }));
    expect(actions.updateSettings).toHaveBeenCalledWith({ revealDelayMs: 1000 });
    await user.click(screen.getByRole("switch", { name: /Let players in without asking/ }));
    expect(actions.updateSettings).toHaveBeenCalledWith({ autoAcceptJoinRequests: true });
  });

  it("offers an invite link while seats are open", () => {
    render(<WaitingRoom room={roomView("p-alice", { members: 3 })} playerId="p-alice" />);
    expect(screen.getByLabelText("Invite link")).toHaveValue(
      `${window.location.origin}/join/ABC234`,
    );
  });

  it("shows each join request in the open seat it would take", async () => {
    const user = userEvent.setup();
    useGame.setState({ joinRequests: [request("r1", "erin")] });
    render(<WaitingRoom room={roomView("p-alice", { members: 2 })} playerId="p-alice" />);

    const seats = screen.getByRole("list", { name: "Seats" });
    const erin = within(seats).getByRole("group", { name: "erin wants to join" });
    // The other open seat is still open.
    expect(within(seats).getAllByText("Open seat")).toHaveLength(1);
    await user.click(within(erin).getByRole("button", { name: "Let in" }));
    expect(actions.respondJoin).toHaveBeenCalledWith("r1", true);
  });

  it("shows join requests only to the host", () => {
    useGame.setState({ joinRequests: [request("r1", "erin")] });
    render(<WaitingRoom room={roomView("p-bob", { members: 2 })} playerId="p-bob" />);
    expect(screen.queryByRole("group", { name: "erin wants to join" })).not.toBeInTheDocument();
  });
});

describe("JoinRequests", () => {
  it("lets the host answer each request", async () => {
    const user = userEvent.setup();
    useGame.setState({ joinRequests: [request("r1", "erin")] });
    render(<JoinRequests />);
    expect(screen.getByText(/wants to join/)).toHaveTextContent("erin wants to join.");
    expect(screen.getByText(/Declined automatically in 2\ds/)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Let in" }));
    expect(actions.respondJoin).toHaveBeenCalledWith("r1", true);
  });
});
