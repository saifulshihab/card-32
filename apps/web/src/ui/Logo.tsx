import { Link } from "react-router";
import { CardBack } from "./PlayingCard";

/** A tilted card back and the name; links home. */
export function Logo({ large = false }: { large?: boolean }) {
  return (
    <Link to="/" className="flex items-center gap-2.5 rounded-md">
      <CardBack
        size="sm"
        className={`-rotate-8 ${large ? "h-[34px] w-6" : "h-7 w-5"} shadow-[inset_0_0_0_2px_var(--color-fg)]`}
      />
      <span className={`font-extrabold tracking-tight ${large ? "text-2xl" : "text-xl"}`}>
        Card 32
      </span>
    </Link>
  );
}
