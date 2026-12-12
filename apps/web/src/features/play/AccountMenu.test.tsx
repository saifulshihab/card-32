import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { initialState, useGame } from "../../store/gameStore";
import { AccountMenu } from "./AccountMenu";

vi.mock("../../net/actions", () => ({
  rename: vi.fn(() => Promise.resolve()),
  signOut: vi.fn(() => Promise.resolve()),
}));
const actions = await import("../../net/actions");

beforeEach(() => {
  vi.clearAllMocks();
  useGame.setState({
    ...initialState,
    connection: "connected",
    session: { playerId: "p-alice", nickname: "alice", roomCode: null },
  });
});

const openMenu = async (user: ReturnType<typeof userEvent.setup>) =>
  user.click(screen.getByRole("button", { name: /Playing as alice/ }));

describe("AccountMenu", () => {
  it("changes your nickname", async () => {
    const user = userEvent.setup();
    render(<AccountMenu />);
    await openMenu(user);
    await user.click(screen.getByRole("button", { name: "Change nickname" }));

    const dialog = screen.getByRole("dialog", { name: "Change nickname" });
    const field = within(dialog).getByLabelText("Nickname");
    expect(field).toHaveValue("alice");
    await user.clear(field);
    await user.type(field, "alicia");
    await user.click(within(dialog).getByRole("button", { name: "Save" }));
    expect(actions.rename).toHaveBeenCalledWith("alicia");
  });

  it("checks the new nickname with the same rules as the server", async () => {
    const user = userEvent.setup();
    render(<AccountMenu />);
    await openMenu(user);
    await user.click(screen.getByRole("button", { name: "Change nickname" }));

    const dialog = screen.getByRole("dialog", { name: "Change nickname" });
    const field = within(dialog).getByLabelText("Nickname");
    await user.clear(field);
    await user.type(field, "a!");
    await user.click(within(dialog).getByRole("button", { name: "Save" }));
    expect(field).toHaveAttribute("aria-invalid", "true");
    expect(actions.rename).not.toHaveBeenCalled();
  });

  it("signs out", async () => {
    const user = userEvent.setup();
    render(<AccountMenu />);
    await openMenu(user);
    await user.click(screen.getByRole("button", { name: "Sign out" }));
    expect(actions.signOut).toHaveBeenCalled();
  });

  it("won't rename while a join request is waiting", async () => {
    const user = userEvent.setup();
    useGame.setState({
      outgoingJoin: { code: "ABC234", requestId: "r1", expiresAt: new Date().toISOString() },
    });
    render(<AccountMenu />);
    await openMenu(user);
    expect(screen.getByRole("button", { name: "Change nickname" })).toBeDisabled();
    expect(screen.getByText("Cancel your join request first.")).toBeInTheDocument();
  });
});
