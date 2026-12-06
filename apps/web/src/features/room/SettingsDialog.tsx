import {
  HANDS_PER_MATCH,
  REVEAL_DELAY_MS,
  type RoomSettings,
  RoomSettingsSchema,
} from "@card-32/protocol";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { updateSettings } from "../../net/actions";
import { showError } from "../../net/client";
import { Button } from "../../ui/Button";
import { Modal } from "../../ui/Modal";

const delays: number[] = [];
for (let ms = REVEAL_DELAY_MS.min; ms <= REVEAL_DELAY_MS.max; ms += REVEAL_DELAY_MS.step) {
  delays.push(ms);
}
const handCounts = Array.from(
  { length: HANDS_PER_MATCH.max - HANDS_PER_MATCH.min + 1 },
  (_, i) => HANDS_PER_MATCH.min + i,
);

const selectClass =
  "w-full rounded-md border border-zinc-700 bg-zinc-950/40 px-3 py-2 text-sm outline-none focus:border-primary";

export function SettingsDialog({
  open,
  settings,
  onClose,
}: {
  open: boolean;
  settings: RoomSettings;
  onClose: () => void;
}) {
  const {
    register,
    handleSubmit,
    formState: { isSubmitting },
  } = useForm<RoomSettings>({ resolver: zodResolver(RoomSettingsSchema), values: settings });

  const onSubmit = async (values: RoomSettings) => {
    try {
      await updateSettings(values);
      onClose();
    } catch (error) {
      showError(error);
    }
  };

  return (
    <Modal open={open} title="Room settings" onClose={onClose}>
      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-5">
        <label className="flex flex-col gap-1.5 text-sm">
          <span className="font-semibold">Hands per match</span>
          <select className={selectClass} {...register("handsPerMatch", { setValueAs: Number })}>
            {handCounts.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1.5 text-sm">
          <span className="font-semibold">Time to show a finished trick</span>
          <select className={selectClass} {...register("revealDelayMs", { setValueAs: Number })}>
            {delays.map((ms) => (
              <option key={ms} value={ms}>
                {ms / 1000} seconds
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-start gap-3 text-sm">
          <input
            type="checkbox"
            className="mt-0.5 size-4 accent-primary"
            {...register("autoAcceptJoinRequests")}
          />
          <span>
            <span className="font-semibold">Let players in without asking</span>
            <span className="block text-zinc-400">Anyone with the code takes a free seat.</span>
          </span>
        </label>
        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" className="mt-0.5 size-4 accent-primary" {...register("listed")} />
          <span>
            <span className="font-semibold">Show in the open rooms list</span>
            <span className="block text-zinc-400">
              When off, players need the code to find you.
            </span>
          </span>
        </label>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" busy={isSubmitting}>
            Save settings
          </Button>
        </div>
      </form>
    </Modal>
  );
}
