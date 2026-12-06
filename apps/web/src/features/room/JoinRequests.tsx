import { useState } from "react";
import { secondsUntil, useNow } from "../../lib/time";
import { respondJoin } from "../../net/actions";
import { showError } from "../../net/client";
import { useGame } from "../../store/gameStore";
import { Button } from "../../ui/Button";

/** Shown to the host on every room screen, so a request is never missed mid-match. */
export function JoinRequests() {
  const requests = useGame((s) => s.joinRequests);
  const now = useNow();
  const [answering, setAnswering] = useState<string | null>(null);

  if (requests.length === 0) return null;

  const answer = async (requestId: string, accept: boolean) => {
    setAnswering(requestId);
    try {
      await respondJoin(requestId, accept);
    } catch (error) {
      showError(error);
    } finally {
      setAnswering(null);
    }
  };

  return (
    <section
      aria-label="Join requests"
      className="fixed top-16 right-4 z-30 flex w-[min(92vw,20rem)] flex-col gap-2"
    >
      {requests.map((request) => (
        <div
          key={request.requestId}
          className="animate-card-arrive rounded-lg border border-zinc-700 bg-zinc-900 p-4 shadow-2xl"
        >
          <p className="text-sm">
            <span className="font-bold">{request.nickname}</span> wants to join.
          </p>
          <p className="mb-3 text-xs text-zinc-400 tabular">
            Declined automatically in {secondsUntil(request.expiresAt, now)}s
          </p>
          <div className="flex gap-2">
            <Button
              variant="primary"
              className="flex-1"
              busy={answering === request.requestId}
              onClick={() => answer(request.requestId, true)}
            >
              Let in
            </Button>
            <Button
              className="flex-1"
              disabled={answering === request.requestId}
              onClick={() => answer(request.requestId, false)}
            >
              Decline
            </Button>
          </div>
        </div>
      ))}
    </section>
  );
}
