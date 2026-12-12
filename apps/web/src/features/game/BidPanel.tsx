import { type MatchView, TRICKS_PER_HAND } from "@card-32/engine";
import { BID } from "@card-32/protocol";
import { useId, useState } from "react";
import { bid } from "../../net/actions";
import { showError } from "../../net/client";
import { Button } from "../../ui/Button";
import { Hand } from "./Hand";
import { bidTotal, isTopCard, pointsForBid } from "./model";

const choices = Array.from({ length: BID.max - BID.min + 1 }, (_, i) => BID.min + i);

function strengthNote(hand: readonly number[]): string {
  const top = hand.filter(isTopCard).sort((a, b) => b - a);
  const rule = "Each trick goes to the single highest card, so these are your likeliest wins.";
  if (top.length === 0) {
    return "None of your cards is among the 8 highest (25 to 32). Each trick goes to the single highest card.";
  }
  return `You hold ${top.length} of the 8 highest cards (${top.join(", ")}), outlined above. ${rule}`;
}

/**
 * Your bid, in a panel under the table rather than a dialog, so the table and the other bids
 * stay in view. It can't be skipped, so there is no close button.
 */
export function BidPanel({ match }: { match: MatchView }) {
  const titleId = useId();
  const [value, setValue] = useState<number | null>(null);
  const [sending, setSending] = useState(false);
  const total = bidTotal(match);

  const submit = async () => {
    if (value === null) return;
    setSending(true);
    try {
      await bid(value);
      setValue(null);
    } catch (error) {
      showError(error);
    } finally {
      setSending(false);
    }
  };

  return (
    <section
      aria-labelledby={titleId}
      className="animate-card-arrive mx-2 flex flex-wrap gap-x-9 gap-y-6 rounded-[22px] border border-line bg-panel p-5 shadow-[0_-12px_32px_rgb(0_0_0/0.4)] sm:mx-4 sm:px-6.5"
    >
      <div className="flex min-w-0 flex-[1_1_24rem] flex-col gap-3.5">
        <h2 id={titleId} className="font-extrabold text-2xl tracking-tight sm:text-[26px]">
          How many tricks will you win?
        </h2>
        <div className="-mt-2">
          <Hand
            cards={match.you.hand}
            playable={false}
            selected={null}
            pending={null}
            onSelect={() => {}}
            onPlay={() => {}}
            size="md"
            outlined={isTopCard}
            overlap={false}
          />
        </div>
        <p className="max-w-[60ch] text-muted text-[15px]">{strengthNote(match.you.hand)}</p>
      </div>

      <div className="flex min-w-0 flex-[1_1_24rem] flex-col gap-3.5">
        <fieldset>
          <legend className="mb-2.5 text-muted text-sm">Your bid</legend>
          <div className="grid grid-cols-4 gap-2">
            {choices.map((n) => (
              <label
                key={n}
                className={`relative flex min-h-16 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-xl border-2 transition has-focus-visible:outline-2 has-focus-visible:outline-accent ${
                  value === n
                    ? "border-accent bg-accent/15"
                    : "border-line bg-raised hover:border-pip"
                }`}
              >
                <input
                  type="radio"
                  name="bid"
                  value={n}
                  checked={value === n}
                  onChange={() => setValue(n)}
                  className="sr-only"
                />
                <span className="font-extrabold text-2xl tabular">{n}</span>
                <span aria-hidden className="text-muted text-xs tabular">
                  +{pointsForBid(n)}
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        <p className="text-muted text-[15px]">
          {value === null ? (
            <>
              Make your bid to score 10 for each trick you bid, plus 1 for each extra trick. Miss it
              and lose 10 for each.
            </>
          ) : (
            <>
              Bid {value}: make it and score <b className="text-accent">+{pointsForBid(value)}</b>,
              plus 1 for each extra trick. Miss it and lose{" "}
              <b className="text-coral">{pointsForBid(value)}</b>. The table would then total{" "}
              {total + value} of {TRICKS_PER_HAND}.
            </>
          )}
        </p>
        <Button
          variant="primary"
          size="lg"
          disabled={value === null}
          busy={sending}
          onClick={submit}
        >
          {value === null ? "Pick a number" : `Bid ${value}`}
        </Button>
      </div>
    </section>
  );
}
