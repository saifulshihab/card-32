import type { JoinRequestNotice } from "@card-32/protocol";
import { useState } from "react";
import { secondsUntil, useNow } from "../../lib/time";
import { respondJoin } from "../../net/actions";
import { showError } from "../../net/client";
import { useGame } from "../../store/gameStore";
import { Button } from "../../ui/Button";

/** One player asking to join, with the host's two answers. */
export function JoinRequestCard({
  request,
  className = "",
}: {
  request: JoinRequestNotice;
  className?: string;
}) {
  const now = useNow();
  const [answering, setAnswering] = useState(false);

  const answer = async (accept: boolean) => {
    setAnswering(true);
    try {
      await respondJoin(request.requestId, accept);
    } catch (error) {
      showError(error);
      setAnswering(false);
    }
  };

  return (
    <fieldset
      aria-label={`${request.nickname} wants to join`}
      className={`animate-card-arrive min-w-0 rounded-[14px] border-2 border-gold bg-ground/95 p-3.5 shadow-2xl ${className}`}
    >
      <p className="text-[15px]">
        <b>{request.nickname}</b> wants to join.
      </p>
      <p className="mt-0.5 text-muted text-xs tabular">
        Declined automatically in {secondsUntil(request.expiresAt, now)}s
      </p>
      <div className="mt-2.5 flex gap-2">
        <Button
          variant="primary"
          className="min-h-10 flex-1 text-sm"
          busy={answering}
          onClick={() => answer(true)}
        >
          Let in
        </Button>
        <Button
          className="min-h-10 flex-1 text-sm"
          disabled={answering}
          onClick={() => answer(false)}
        >
          Decline
        </Button>
      </div>
    </fieldset>
  );
}

/** Shown to the host during a match, so a request is never missed. */
export function JoinRequests() {
  const requests = useGame((s) => s.joinRequests);
  if (requests.length === 0) return null;
  return (
    <section
      aria-label="Join requests"
      className="fixed top-16 right-4 z-30 flex w-[min(92vw,20rem)] flex-col gap-2"
    >
      {requests.map((request) => (
        <JoinRequestCard key={request.requestId} request={request} />
      ))}
    </section>
  );
}
