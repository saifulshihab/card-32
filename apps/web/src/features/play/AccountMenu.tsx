import { NicknameSchema } from "@card-32/protocol";
import { zodResolver } from "@hookform/resolvers/zod";
import { ChevronDown, LogOut, PencilLine } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import toast from "react-hot-toast";
import { z } from "zod";
import { rename, signOut } from "../../net/actions";
import { showError } from "../../net/client";
import { useGame } from "../../store/gameStore";
import { Button } from "../../ui/Button";
import { Modal } from "../../ui/Modal";
import { StatusDot } from "../../ui/StatusDot";
import { TextField } from "../../ui/TextField";

const RenameSchema = z.object({ nickname: NicknameSchema });

function RenameDialog({
  open,
  current,
  onClose,
}: {
  open: boolean;
  current: string;
  onClose: () => void;
}) {
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<{ nickname: string }>({
    resolver: zodResolver(RenameSchema),
    values: { nickname: current },
  });

  const onSubmit = async ({ nickname }: { nickname: string }) => {
    if (nickname === current) {
      onClose();
      return;
    }
    try {
      await rename(nickname);
      toast.success(`You're now ${nickname}.`);
      onClose();
    } catch (error) {
      setError("nickname", {
        message: error instanceof Error ? error.message : "Couldn't change your nickname.",
      });
    }
  };

  return (
    <Modal open={open} title="Change nickname" onClose={onClose}>
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-5">
        <TextField
          label="Nickname"
          autoComplete="nickname"
          autoFocus
          error={errors.nickname?.message}
          hint="3 to 12 letters, numbers or _"
          {...register("nickname")}
        />
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" busy={isSubmitting}>
            Save
          </Button>
        </div>
      </form>
    </Modal>
  );
}

/**
 * Who you are playing as, with a menu to change your nickname or sign out. Shown only outside
 * a room: inside one, your name is part of the table, and you leave the room first.
 */
export function AccountMenu() {
  const session = useGame((s) => s.session);
  const online = useGame((s) => s.connection === "connected");
  const pendingJoin = useGame((s) => s.outgoingJoin !== null);
  const [open, setOpen] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const menuId = useId();
  const root = useRef<HTMLDivElement>(null);

  // Close the menu on Escape or a click anywhere else.
  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!session) return null;

  const onSignOut = async () => {
    setSigningOut(true);
    try {
      await signOut();
      toast.success("Signed out.");
    } catch (error) {
      showError(error);
      setSigningOut(false);
    }
  };

  const item =
    "flex min-h-11 w-full items-center gap-2.5 rounded-lg px-3 text-left text-[15px] hover:bg-raised disabled:pointer-events-none disabled:opacity-50";

  return (
    <div ref={root} className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((o) => !o)}
        className="flex min-h-11 items-center gap-2 rounded-[10px] px-3 text-[15px] text-muted hover:bg-raised"
      >
        <StatusDot online={online} />
        <span>
          Playing as <b className="text-fg">{session.nickname}</b>
        </span>
        <ChevronDown
          aria-hidden
          className={`size-4 transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>
      {open ? (
        <div
          id={menuId}
          className="animate-card-arrive absolute right-0 z-30 mt-1.5 flex w-60 flex-col gap-0.5 rounded-xl border border-line bg-panel p-1.5 shadow-2xl"
        >
          <button
            type="button"
            className={item}
            disabled={pendingJoin}
            onClick={() => {
              setOpen(false);
              setRenaming(true);
            }}
          >
            <PencilLine className="size-4 text-muted" aria-hidden /> Change nickname
          </button>
          {pendingJoin ? (
            <p className="px-3 pb-1 text-muted text-xs">Cancel your join request first.</p>
          ) : null}
          <button
            type="button"
            className={`${item} text-coral`}
            disabled={signingOut}
            aria-busy={signingOut || undefined}
            onClick={onSignOut}
          >
            <LogOut className="size-4" aria-hidden /> Sign out
          </button>
        </div>
      ) : null}
      <RenameDialog open={renaming} current={session.nickname} onClose={() => setRenaming(false)} />
    </div>
  );
}
