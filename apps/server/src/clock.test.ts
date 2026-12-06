import { ERROR_MESSAGES } from "@card-32/protocol";
import { describe, expect, it } from "vitest";
import { systemClock } from "./clock";
import { AppError } from "./errors";

describe("systemClock", () => {
  it("runs a scheduled callback after the delay", async () => {
    const ran = await new Promise<boolean>((resolve) => {
      systemClock.schedule(() => resolve(true), 5);
    });
    expect(ran).toBe(true);
  });

  it("does not run a cancelled callback", async () => {
    let ran = false;
    const cancel = systemClock.schedule(() => {
      ran = true;
    }, 5);
    cancel();
    cancel(); // cancelling twice is harmless
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(ran).toBe(false);
  });

  it("reports the current time", () => {
    expect(Math.abs(systemClock.now() - Date.now())).toBeLessThan(50);
  });
});

describe("AppError", () => {
  it("uses the protocol's default message unless given one", () => {
    expect(new AppError("NOT_HOST")).toMatchObject({
      code: "NOT_HOST",
      message: ERROR_MESSAGES.NOT_HOST,
    });
    expect(new AppError("NOT_FOUND", "No room with that code.").message).toBe(
      "No room with that code.",
    );
  });
});
