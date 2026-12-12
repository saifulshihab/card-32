import type { Seat } from "@card-32/engine";

/** Where a seat sits on screen, seen from the viewer's chair. Clockwise from the bottom. */
export type TablePosition = "bottom" | "left" | "top" | "right";

const POSITIONS: readonly TablePosition[] = ["bottom", "left", "top", "right"];

/** The viewer is always at the bottom; the next seat clockwise is on their left. */
export function tablePosition(seat: Seat, viewerSeat: Seat): TablePosition {
  return POSITIONS[(seat - viewerSeat + 4) % 4] as TablePosition;
}

/** A stable colour per player for chat names, so a player keeps their colour. */
const NAME_COLOURS = ["#f0715a", "#5ab4f0", "#34d399", "#f2c14e", "#b49cff", "#ff8fc0"];

export function nameColour(playerId: string): string {
  let hash = 0;
  for (const char of playerId) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return NAME_COLOURS[hash % NAME_COLOURS.length] as string;
}
