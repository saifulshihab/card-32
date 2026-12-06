export function StatusDot({ online, label }: { online: boolean; label?: string }) {
  return (
    <span
      className="relative inline-flex size-2"
      role="img"
      aria-label={label ?? (online ? "Online" : "Offline")}
    >
      {online ? (
        <span className="absolute inline-flex size-full animate-ping rounded-full bg-primary opacity-60 motion-reduce:hidden" />
      ) : null}
      <span
        className={`relative inline-flex size-2 rounded-full ${online ? "bg-primary" : "bg-red-500"}`}
      />
    </span>
  );
}
