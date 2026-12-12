import type { ButtonHTMLAttributes } from "react";

type Variant = "primary" | "secondary" | "danger" | "ghost";
type Size = "md" | "lg";

const variants: Record<Variant, string> = {
  primary: "bg-accent font-extrabold text-ink hover:bg-accent-soft",
  secondary: "border border-line bg-raised text-fg hover:border-pip",
  danger: "bg-coral font-extrabold text-ink hover:brightness-110",
  ghost: "text-muted hover:bg-raised hover:text-fg",
};

const sizes: Record<Size, string> = {
  md: "min-h-11 rounded-[10px] px-4 text-[15px]",
  lg: "min-h-[50px] rounded-xl px-5 text-[17px]",
};

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  /** Shows that the action is in progress and blocks repeat clicks. */
  busy?: boolean;
}

export function Button({
  variant = "secondary",
  size = "md",
  busy = false,
  disabled,
  className = "",
  type = "button",
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled === true || busy}
      aria-busy={busy || undefined}
      className={`inline-flex items-center justify-center gap-2 whitespace-nowrap font-semibold transition active:scale-[0.97] disabled:pointer-events-none ${
        variant === "primary" ? "disabled:bg-raised disabled:text-muted" : "disabled:opacity-50"
      } ${variants[variant]} ${sizes[size]} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

/** A square button that shows only an icon; `label` is its accessible name and tooltip. */
export function IconButton({
  label,
  className = "",
  type = "button",
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={`grid size-11 shrink-0 place-items-center rounded-[10px] text-muted transition hover:bg-raised hover:text-fg ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}
