import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { NicknameForm } from "./NicknameForm";

vi.mock("../../net/actions", () => ({
  startSession: vi.fn((nickname: string) =>
    nickname === "taken_" ? Promise.reject(new Error("Server said no.")) : Promise.resolve(),
  ),
}));
const actions = await import("../../net/actions");

describe("NicknameForm", () => {
  it("checks the nickname with the shared schema before asking the server", async () => {
    const user = userEvent.setup();
    render(<NicknameForm />);
    await user.type(screen.getByLabelText("Nickname"), "a b");
    await user.click(screen.getByRole("button", { name: "Continue" }));

    expect(
      await screen.findByText("Nickname can only use letters, numbers and _"),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Nickname")).toHaveAttribute("aria-invalid", "true");
    expect(actions.startSession).not.toHaveBeenCalled();
  });

  it("starts a session with a trimmed nickname", async () => {
    const user = userEvent.setup();
    render(<NicknameForm />);
    await user.type(screen.getByLabelText("Nickname"), "  alice ");
    await user.click(screen.getByRole("button", { name: "Continue" }));
    expect(actions.startSession).toHaveBeenCalledWith("alice");
  });

  it("shows the server's error", async () => {
    const user = userEvent.setup();
    render(<NicknameForm />);
    await user.type(screen.getByLabelText("Nickname"), "taken_");
    await user.click(screen.getByRole("button", { name: "Continue" }));
    expect(await screen.findByText("Server said no.")).toBeInTheDocument();
  });
});
