// Validation for everything a client sends. Objects strip unknown keys, so fields like
// `playerId` or `socketId` smuggled into a payload never reach a handler.
import { z } from "zod";
import { BID, CARD, CHAT, HANDS_PER_MATCH, NICKNAME, REVEAL_DELAY_MS, ROOM_CODE } from "./limits";

export const NicknameSchema = z
  .string()
  .trim()
  .min(NICKNAME.minLength, `Nickname must be at least ${NICKNAME.minLength} characters`)
  .max(NICKNAME.maxLength, `Nickname can be at most ${NICKNAME.maxLength} characters`)
  .regex(NICKNAME.pattern, "Nickname can only use letters, numbers and _");

/** Accepts lower case and surrounding spaces, since people type codes by hand. */
export const RoomCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .length(ROOM_CODE.length, `Room code must be ${ROOM_CODE.length} characters`)
  .regex(new RegExp(`^[${ROOM_CODE.alphabet}]+$`), "That is not a valid room code");

export const PlayerIdSchema = z.uuid();
export const RequestIdSchema = z.uuid();

export const ChatTextSchema = z
  .string()
  .trim()
  .min(1, "Message is empty")
  .max(CHAT.maxLength, `Message can be at most ${CHAT.maxLength} characters`);

export const BidSchema = z.number().int().min(BID.min).max(BID.max);
export const CardSchema = z.number().int().min(CARD.min).max(CARD.max);

export const RoomSettingsSchema = z.object({
  /** Shown in the public rooms list. Unlisted rooms can still be joined by code. */
  listed: z.boolean(),
  autoAcceptJoinRequests: z.boolean(),
  /** How long a completed trick stays on the table. */
  revealDelayMs: z
    .number()
    .int()
    .min(REVEAL_DELAY_MS.min)
    .max(REVEAL_DELAY_MS.max)
    .multipleOf(REVEAL_DELAY_MS.step),
  handsPerMatch: z.number().int().min(HANDS_PER_MATCH.min).max(HANDS_PER_MATCH.max),
});
export type RoomSettings = z.infer<typeof RoomSettingsSchema>;

export const RoomSettingsPatchSchema = RoomSettingsSchema.partial();
export type RoomSettingsPatch = z.infer<typeof RoomSettingsPatchSchema>;

export const DEFAULT_ROOM_SETTINGS: RoomSettings = {
  listed: true,
  autoAcceptJoinRequests: false,
  revealDelayMs: REVEAL_DELAY_MS.default,
  handsPerMatch: HANDS_PER_MATCH.default,
};

/** Payload schema for events that take no data. Any keys sent are stripped. */
export const EmptySchema = z.object({});
