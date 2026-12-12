import type { MatchView, Seat } from "@card-32/engine";
import { useDroppable } from "@dnd-kit/core";
import { type CSSProperties, useEffect, useLayoutEffect, useRef, useState } from "react";
import { type TablePosition, tablePosition } from "../../lib/seats";
import { TableCard } from "../../ui/PlayingCard";
import type { SeatInfo } from "./model";

export const TABLE_DROP_ID = "table";

/** Each played card lands in front of the player who played it. */
const slot: Record<TablePosition, string> = {
  bottom: "col-start-2 row-start-3",
  left: "col-start-1 row-start-2",
  top: "col-start-2 row-start-1",
  right: "col-start-3 row-start-2",
};

/** How long the flip takes (see `.flip-inner` in styles.css). */
const FLIP_MS = 420;
const GATHER_MS = 300;
const COLLECT_MS = 280;
/** How long the gathered pile rests on the winning card before it is collected. */
const HOLD_MS = 150;
/** Finish collecting this long before the server starts the next trick. */
const MARGIN_MS = 40;

/**
 * When a finished trick's cards move, in ms after it is revealed. The trick stays on the table
 * for `revealDelayMs` (a room setting, 1–5 s):
 *   reveal  — all four cards turn over and the winning card lifts;
 *   gather  — the other cards fly onto the winning card;
 *   collect — the pile flies to the winner's seat and fades.
 */
export function trickTimeline(revealDelayMs: number): { gatherAt: number; collectAt: number } {
  // Collect as late as possible; never before the flip and gather have had their time.
  const collectAt = Math.max(revealDelayMs - COLLECT_MS - MARGIN_MS, FLIP_MS + GATHER_MS);
  // Gather just before that, leaving the revealed cards visible as long as possible.
  const gatherAt = Math.max(collectAt - GATHER_MS - HOLD_MS, FLIP_MS);
  return { gatherAt, collectAt };
}

type Stage = "reveal" | "gather" | "collect";
type Point = { x: number; y: number };

const center = (el: Element): Point => {
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
};

const prefersReducedMotion = () =>
  typeof window.matchMedia === "function" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function TrickArea({
  match,
  seats,
  canDrop,
  revealDelayMs,
}: {
  match: MatchView;
  seats: readonly SeatInfo[];
  canDrop: boolean;
  revealDelayMs: number;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: TABLE_DROP_ID, disabled: !canDrop });
  const resolved = match.phase === "trickComplete";
  const winner = resolved ? match.lastTrickWinner : null;

  const [stage, setStage] = useState<Stage>("reveal");
  const cards = useRef(new Map<Seat, HTMLDivElement>());
  const [gather, setGather] = useState(new Map<Seat, Point>());
  const [collect, setCollect] = useState<Point | null>(null);

  // Drive the finish of a trick on a timeline that ends before the next trick starts.
  useEffect(() => {
    setStage("reveal");
    setGather(new Map());
    setCollect(null);
    if (winner === null || prefersReducedMotion()) return;
    const { gatherAt, collectAt } = trickTimeline(revealDelayMs);
    const timers = [
      setTimeout(() => setStage("gather"), gatherAt),
      setTimeout(() => setStage("collect"), collectAt),
    ];
    return () => timers.forEach(clearTimeout);
  }, [winner, revealDelayMs]);

  // Measure where things are on screen at the moment each stage starts, before it paints, so the
  // transition starts from where the cards are. Measuring (rather than assuming a layout) keeps it
  // right on phones, where the opponents sit in a row above the table.
  useLayoutEffect(() => {
    if (winner === null) return;
    const winnerCard = cards.current.get(winner);
    if (!winnerCard) return;
    const target = center(winnerCard);

    if (stage === "gather") {
      const offsets = new Map<Seat, Point>();
      for (const [seat, el] of cards.current) {
        if (seat === winner) continue;
        const from = center(el);
        offsets.set(seat, { x: target.x - from.x, y: target.y - from.y });
      }
      setGather(offsets);
    }
    if (stage === "collect") {
      const plate = document.querySelector(`[data-seat-plate="${winner}"]`);
      if (!plate) return;
      const to = center(plate);
      setCollect({ x: to.x - target.x, y: to.y - target.y });
    }
  }, [stage, winner]);

  const motion = (seat: Seat): CSSProperties => {
    const g = gather.get(seat) ?? { x: 0, y: 0 };
    if (stage === "collect" && collect) {
      return {
        transform: `translate(${g.x + collect.x}px, ${g.y + collect.y}px) scale(0.35)`,
        opacity: 0,
        transition: `transform ${COLLECT_MS}ms ease-in, opacity ${COLLECT_MS}ms ease-in`,
      };
    }
    if (stage !== "reveal" && seat !== winner) {
      return {
        transform: `translate(${g.x}px, ${g.y}px)`,
        transition: `transform ${GATHER_MS}ms cubic-bezier(0.3, 0.7, 0.4, 1)`,
      };
    }
    return {};
  };

  return (
    <section
      ref={setNodeRef}
      aria-label="Cards on the table"
      data-stage={resolved ? stage : undefined}
      className={`grid size-64 grid-cols-3 grid-rows-3 place-items-center rounded-full border-2 border-dashed transition sm:size-75 ${
        isOver ? "border-accent bg-accent/15" : canDrop ? "border-accent/70" : "border-accent/35"
      }`}
    >
      {/* Who still has to play this trick: an empty place in front of each of them. */}
      {match.phase === "playing"
        ? seats
            .filter((s) => !match.trick.plays.some((p) => p.seat === s.seat))
            .map((s) => (
              <div
                key={s.seat}
                aria-hidden
                className={`${slot[s.position]} grid h-20 w-14 place-items-center rounded-lg border-2 border-dashed text-center text-xs leading-tight ${
                  s.isYou ? "border-accent font-semibold text-accent" : "border-fg/40 text-soft"
                }`}
              >
                <span className="max-w-full truncate px-0.5">
                  {s.isYou ? (
                    <>
                      Your
                      <br /> card
                    </>
                  ) : (
                    s.nickname
                  )}
                </span>
              </div>
            ))
        : null}
      {match.trick.plays.map((p) => {
        const won = p.seat === winner;
        return (
          // Keyed by seat: the same element turns over when the trick is revealed.
          // Each new trick starts from an empty table, so keys never carry over.
          // The outer element carries the flight; the inner one the flip, lift and dimming,
          // which are CSS animations and would otherwise override the inline transform.
          <div
            key={p.seat}
            ref={(el) => {
              if (el) cards.current.set(p.seat, el);
              else cards.current.delete(p.seat);
            }}
            className={`${slot[tablePosition(p.seat, match.you.seat)]} ${won ? "z-10" : ""}`}
            style={motion(p.seat)}
          >
            <div
              className={`animate-card-arrive rounded-md transition-opacity duration-300 ${
                won ? "animate-winner" : resolved ? "opacity-50 delay-500" : ""
              }`}
            >
              <TableCard value={p.card} />
            </div>
          </div>
        );
      })}
      {match.trick.plays.length === 0 && canDrop ? (
        <p className="col-start-2 row-start-2 text-center text-soft text-xs">Play a card here</p>
      ) : null}
    </section>
  );
}
