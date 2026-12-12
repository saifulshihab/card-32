import { describe, expect, it } from "vitest";
import { CHAT } from "./limits";
import {
  BidSchema,
  CardSchema,
  ChatTextSchema,
  DEFAULT_ROOM_SETTINGS,
  NicknameSchema,
  RoomCodeSchema,
  RoomSettingsPatchSchema,
  RoomSettingsSchema,
} from "./schemas";

describe("NicknameSchema", () => {
  it.each(["bob", "alice_42", "ABCDEFGHIJKL"])("accepts %j", (value) => {
    expect(NicknameSchema.parse(value)).toBe(value);
  });

  it("trims surrounding spaces", () => {
    expect(NicknameSchema.parse("  carol  ")).toBe("carol");
  });

  it.each([
    ["too short", "ab"],
    ["too long", "ABCDEFGHIJKLM"],
    ["a space", "bad name"],
    ["markup", "<b>hi</b>"],
    ["non-ASCII letters", "émile"],
    ["only spaces", "     "],
  ])("rejects %s", (_, value) => {
    expect(NicknameSchema.safeParse(value).success).toBe(false);
  });

  it("gives a readable message", () => {
    const result = NicknameSchema.safeParse("ab");
    expect(result.error?.issues[0]?.message).toBe("Nickname must be at least 3 characters");
  });
});

describe("RoomCodeSchema", () => {
  it("normalizes case and spaces", () => {
    expect(RoomCodeSchema.parse("  abc234 ")).toBe("ABC234");
  });

  it.each([
    ["5 characters", "ABC23"],
    ["7 characters", "ABC2345"],
    ["look-alike O", "ABCO23"],
    ["look-alike 1", "ABC123"],
    ["look-alike I", "ABCI23"],
    ["punctuation", "ABC-23"],
  ])("rejects %s", (_, value) => {
    expect(RoomCodeSchema.safeParse(value).success).toBe(false);
  });
});

describe("ChatTextSchema", () => {
  it("trims and accepts up to the limit", () => {
    expect(ChatTextSchema.parse("  hello  ")).toBe("hello");
    expect(ChatTextSchema.parse("x".repeat(CHAT.maxLength))).toHaveLength(CHAT.maxLength);
  });

  it.each([
    ["empty", ""],
    ["whitespace only", "   \n\t "],
    ["over the limit", "x".repeat(CHAT.maxLength + 1)],
  ])("rejects %s", (_, value) => {
    expect(ChatTextSchema.safeParse(value).success).toBe(false);
  });
});

describe("game input", () => {
  it.each([1, 8])("accepts bid %i", (value) => expect(BidSchema.parse(value)).toBe(value));
  it.each([0, 9, 2.5, "3"])("rejects bid %j", (value) =>
    expect(BidSchema.safeParse(value).success).toBe(false),
  );
  it.each([1, 32])("accepts card %i", (value) => expect(CardSchema.parse(value)).toBe(value));
  it.each([0, 33, 4.5, "7"])("rejects card %j", (value) =>
    expect(CardSchema.safeParse(value).success).toBe(false),
  );
});

describe("RoomSettingsSchema", () => {
  it("accepts the defaults", () => {
    expect(RoomSettingsSchema.parse(DEFAULT_ROOM_SETTINGS)).toEqual(DEFAULT_ROOM_SETTINGS);
  });

  it.each([1000, 2500, 5000])("accepts revealDelayMs %i", (revealDelayMs) => {
    expect(RoomSettingsSchema.safeParse({ ...DEFAULT_ROOM_SETTINGS, revealDelayMs }).success).toBe(
      true,
    );
  });

  it.each([
    { revealDelayMs: 500 },
    { revealDelayMs: 5500 },
    { revealDelayMs: 2200 },
    { handsPerMatch: 0 },
    { handsPerMatch: 11 },
    { handsPerMatch: 2.5 },
    { listed: "yes" },
  ])("rejects %j", (override) => {
    expect(RoomSettingsSchema.safeParse({ ...DEFAULT_ROOM_SETTINGS, ...override }).success).toBe(
      false,
    );
  });

  it("requires every field", () => {
    expect(RoomSettingsSchema.safeParse({ listed: true }).success).toBe(false);
  });
});

describe("RoomSettingsPatchSchema", () => {
  it("accepts any subset of valid fields, including none", () => {
    expect(RoomSettingsPatchSchema.parse({})).toEqual({});
    expect(RoomSettingsPatchSchema.parse({ handsPerMatch: 3 })).toEqual({ handsPerMatch: 3 });
  });

  it("still validates the fields it contains", () => {
    expect(RoomSettingsPatchSchema.safeParse({ handsPerMatch: 50 }).success).toBe(false);
  });
});
