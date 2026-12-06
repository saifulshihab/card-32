import { CreateSessionRequestSchema } from "@card-32/protocol";
import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { startSession } from "../../net/actions";
import { Button } from "../../ui/Button";
import { TextField } from "../../ui/TextField";

interface FormValues {
  nickname: string;
}

/** Same rules as the server: the schema comes from the shared protocol package. */
export function NicknameForm() {
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(CreateSessionRequestSchema) });

  const onSubmit = async ({ nickname }: FormValues) => {
    setServerError(null);
    try {
      await startSession(nickname);
    } catch (error) {
      setServerError(error instanceof Error ? error.message : "Something went wrong.");
    }
  };

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      noValidate
      className="flex w-full max-w-sm flex-col gap-5 rounded-xl bg-zinc-800 p-7 shadow-xl"
    >
      <div>
        <h1 className="font-extrabold text-2xl">Choose a nickname</h1>
        <p className="mt-1 text-sm text-zinc-400">Other players will see this name at the table.</p>
      </div>
      <TextField
        label="Nickname"
        autoComplete="nickname"
        autoFocus
        error={errors.nickname?.message ?? serverError ?? undefined}
        hint="3 to 12 letters, numbers or _"
        {...register("nickname")}
      />
      <Button type="submit" variant="primary" busy={isSubmitting}>
        Continue
      </Button>
    </form>
  );
}
