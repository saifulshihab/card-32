import { type MatchView, TRICKS_PER_HAND } from "@card-32/engine";
import { BID } from "@card-32/protocol";
import { useState } from "react";
import { bid } from "../../net/actions";
import { showError } from "../../net/client";
import { Button } from "../../ui/Button";
import { Modal } from "../../ui/Modal";
import { CardFace } from "../../ui/PlayingCard";
import { bidTotal, type SeatInfo } from "./model";

const choices = Array.from({ length: BID.max - BID.min + 1 }, (_, i) => BID.min + i);

/** Your bid can't be skipped, so the dialog has no close button. */
export function BidDialog({
  open,
  match,
  seats,
}: {
  open: boolean;
  match: MatchView;
  seats: readonly SeatInfo[];
}) {
  const [value, setValue] = useState<number | null>(null);
  const [sending, setSending] = useState(false);
  const others = seats.filter((s) => !s.isYou && s.bid !== null);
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
    <Modal open={open} title="How many tricks will you win?" className="w-[min(94vw,34rem)]">
      <ul className="mb-5 flex flex-wrap justify-center gap-1.5" aria-label="Your cards">
        {match.you.hand.map((card) => (
          <li key={card}>
            <CardFace value={card} size="md" />
          </li>
        ))}
      </ul>

      <p className="mb-4 text-sm text-zinc-300">
        {others.length === 0
          ? "You bid first this hand."
          : `${others.map((s) => `${s.nickname} bid ${s.bid}`).join(", ")}. That's ${total} of ${TRICKS_PER_HAND} tricks so far.`}
      </p>

      <fieldset className="mb-6">
        <legend className="sr-only">Your bid</legend>
        <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
          {choices.map((n) => (
            <label
              key={n}
              className={`grid h-12 cursor-pointer place-items-center rounded-lg border-2 font-extrabold text-lg tabular transition has-focus-visible:outline-2 has-focus-visible:outline-primary-strong ${
                value === n
                  ? "border-primary-strong bg-primary/20"
                  : "border-zinc-700 hover:border-zinc-500"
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
              {n}
            </label>
          ))}
        </div>
      </fieldset>

      <p className="mb-4 text-xs text-zinc-400">
        Make it and you score {value === null ? "10 per trick you bid" : `${value * 10}`}, plus 1
        for each extra trick. Miss it and you lose {value === null ? "the same" : value * 10}.
      </p>
      <Button
        variant="primary"
        className="w-full"
        disabled={value === null}
        busy={sending}
        onClick={submit}
      >
        {value === null ? "Pick a number" : `Bid ${value}`}
      </Button>
    </Modal>
  );
}
