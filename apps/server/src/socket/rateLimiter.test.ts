import { describe, expect, it } from "vitest";
import { ManualClock } from "../../test/manualClock";
import { RateLimiter } from "./rateLimiter";

const limits = { chat: { max: 2, windowMs: 1000 }, action: { max: 3, windowMs: 1000 } };

describe("RateLimiter", () => {
  it("allows up to max events per window, per player and class", () => {
    const limiter = new RateLimiter(new ManualClock(), limits);
    expect([1, 2, 3].map(() => limiter.take("p1", "chat"))).toEqual([true, true, false]);
    expect(limiter.take("p2", "chat")).toBe(true);
    expect(limiter.take("p1", "action")).toBe(true);
  });

  it("resets when the window passes", () => {
    const clock = new ManualClock();
    const limiter = new RateLimiter(clock, limits);
    limiter.take("p1", "chat");
    limiter.take("p1", "chat");
    expect(limiter.take("p1", "chat")).toBe(false);
    clock.advance(1000);
    expect(limiter.take("p1", "chat")).toBe(true);
  });

  it("forgets a player", () => {
    const limiter = new RateLimiter(new ManualClock(), limits);
    limiter.take("p1", "chat");
    limiter.take("p1", "chat");
    limiter.forget("p1");
    expect(limiter.take("p1", "chat")).toBe(true);
  });
});
