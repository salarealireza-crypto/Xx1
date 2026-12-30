import { avatarThemeFor, initialsFor, portraitFor } from "@/lib/game/portraits";
import { cn } from "@/lib/utils";

interface CharacterAvatarProps {
  name: string;
  role?: string;
  faction?: string;
  size?: "sm" | "md" | "lg";
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<CharacterAvatarProps["size"]>, string> = {
  sm: "h-10 w-8 rounded-md",
  md: "h-16 w-12 rounded-lg",
  lg: "h-24 w-[4.5rem] rounded-lg",
};

const INITIAL_CLASSES: Record<NonNullable<CharacterAvatarProps["size"]>, string> = {
  sm: "text-[10px]",
  md: "text-xs",
  lg: "text-sm",
};

export function CharacterAvatar({ name, role, faction, size = "md", className }: CharacterAvatarProps) {
  const src = portraitFor(name);
  const theme = avatarThemeFor(role, faction);
  const sizeCls = SIZE_CLASSES[size];

  if (src) {
    return (
      <img
        src={src}
        alt={name}
        referrerPolicy="no-referrer"
        className={cn(
          sizeCls,
          "shrink-0 border border-line-strong object-cover object-top shadow-sm",
          className,
        )}
      />
    );
  }

  const initials = initialsFor(name);

  return (
    <div
      aria-label={name}
      className={cn(
        sizeCls,
        "relative flex shrink-0 flex-col items-center justify-end overflow-hidden border select-none",
        theme.border,
        className,
      )}
      style={{
        background: `linear-gradient(165deg, ${theme.bgFrom} 0%, ${theme.bgTo} 100%)`,
      }}
    >
      {/* Subtle illustrated 2D bust silhouette */}
      <svg
        viewBox="0 0 64 80"
        className="absolute inset-0 h-full w-full opacity-90"
        aria-hidden="true"
      >
        <defs>
          <radialGradient id={`rim-${initials}`} cx="50%" cy="22%" r="60%">
            <stop offset="0%" stopColor={theme.accent} stopOpacity="0.32" />
            <stop offset="100%" stopColor={theme.accent} stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width="64" height="80" fill={`url(#rim-${initials})`} />
        {/* Hair/head ring framing */}
        <circle cx="32" cy="27" r="14" fill="none" stroke={theme.accent} strokeOpacity="0.28" strokeWidth="1" />
        {/* Head */}
        <circle cx="32" cy="27" r="10.5" fill="#181615" stroke={theme.accent} strokeOpacity="0.72" strokeWidth="1.2" />
        {/* Shoulders / high-collar coat */}
        <path
          d="M9 80 C10 56 20 44 32 44 C44 44 54 56 55 80 Z"
          fill="#151413"
          stroke={theme.accent}
          strokeOpacity="0.65"
          strokeWidth="1.2"
        />
        <path d="M26 45 L32 56 L38 45" fill="none" stroke={theme.accent} strokeOpacity="0.55" strokeWidth="1" />
        {/* Subtle horizontal draft rule */}
        <line x1="10" y1="68" x2="54" y2="68" stroke={theme.accent} strokeOpacity="0.2" strokeWidth="0.8" />
      </svg>
      <span
        className={cn("relative z-10 mb-1.5 font-mono font-medium tracking-[0.12em]", INITIAL_CLASSES[size])}
        style={{ color: theme.glyph }}
      >
        {initials}
      </span>
    </div>
  );
}
