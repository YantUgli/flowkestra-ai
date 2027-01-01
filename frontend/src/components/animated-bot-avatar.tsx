/* eslint-disable react-refresh/only-export-components */
import { useId } from "react";
import { cn } from "@/lib/utils.ts";

export type BotAvatarCharacter =
  | "nova"
  | "aria"
  | "koda"
  | "pulse"
  | "pixel"
  | "upload";

export type BotAvatarMood = "idle" | "greeting" | "thinking" | "happy";

export const BOT_AVATAR_CHARACTERS: Array<{
  id: Exclude<BotAvatarCharacter, "upload">;
  name: string;
  tagline: string;
}> = [
  { id: "nova", name: "Nova", tagline: "Friendly AI Bot" },
  { id: "aria", name: "Aria", tagline: "Warm Concierge" },
  { id: "koda", name: "Koda", tagline: "Playful Buddy" },
  { id: "pulse", name: "Pulse", tagline: "Sleek Orb" },
  { id: "pixel", name: "Pixel", tagline: "Smart Companion" },
];

export function AnimatedBotAvatar({
  character = "nova",
  mood = "idle",
  accentColor = "#16a34a",
  animate = true,
  avatarUrl,
  size = 44,
  className,
}: {
  character?: BotAvatarCharacter;
  mood?: BotAvatarMood;
  accentColor?: string;
  animate?: boolean;
  avatarUrl?: string | null;
  size?: number;
  className?: string;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const isCustomUpload = character === "upload" && Boolean(avatarUrl);

  const eyeAnimClass = animate
    ? mood === "thinking"
      ? "omni-bot-think"
      : "omni-bot-blink"
    : "";

  const headMotionClass = animate
    ? mood === "greeting"
      ? "omni-bot-greet"
      : mood === "happy"
        ? "omni-bot-happy"
        : mood === "thinking"
          ? "omni-bot-ponder"
          : "omni-bot-float"
    : "";

  const isSmilingEyes = mood === "happy" || mood === "greeting";

  return (
    <div
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center select-none",
        className,
      )}
      style={{ width: size, height: size }}
    >
      <style>{`
        @keyframes omniBotFloat {
          0%, 100% { transform: translateY(0px); }
          50% { transform: translateY(-2px); }
        }
        @keyframes omniBotGreet {
          0%, 100% { transform: translateY(0px) rotate(0deg) scale(1); }
          25% { transform: translateY(-2.5px) rotate(-6deg) scale(1.04); }
          55% { transform: translateY(-2px) rotate(6deg) scale(1.04); }
          80% { transform: translateY(-1px) rotate(-3deg) scale(1.02); }
        }
        @keyframes omniBotHappy {
          0%, 100% { transform: translateY(0px) scale(1); }
          35% { transform: translateY(-3px) scale(1.06); }
          70% { transform: translateY(-1px) scale(1.03); }
        }
        @keyframes omniBotPonder {
          0%, 100% { transform: rotate(-2deg) translateY(0px); }
          50% { transform: rotate(2deg) translateY(-1px); }
        }
        @keyframes omniBotBlink {
          0%, 44%, 48%, 92%, 96%, 100% { transform: scaleY(1); }
          46%, 94% { transform: scaleY(0.1); }
        }
        @keyframes omniBotThinkEyes {
          0%, 100% { transform: translate(0px, 0px); }
          30% { transform: translate(2.2px, -1.2px); }
          70% { transform: translate(-2.2px, -1.2px); }
        }
        @keyframes omniBotSparkle {
          0%, 100% { opacity: 0.35; transform: scale(0.85); }
          50% { opacity: 1; transform: scale(1.15); }
        }
        .omni-bot-float { animation: omniBotFloat 3.4s ease-in-out infinite; }
        .omni-bot-greet { animation: omniBotGreet 1.4s ease-in-out infinite; }
        .omni-bot-happy { animation: omniBotHappy 1.1s ease-in-out infinite; }
        .omni-bot-ponder { animation: omniBotPonder 2.4s ease-in-out infinite; }
        .omni-bot-blink {
          transform-box: fill-box;
          transform-origin: center;
          animation: omniBotBlink 4.2s ease-in-out infinite;
        }
        .omni-bot-think {
          transform-box: fill-box;
          transform-origin: center;
          animation: omniBotThinkEyes 1.8s ease-in-out infinite;
        }
        .omni-bot-sparkle {
          transform-box: fill-box;
          transform-origin: center;
          animation: omniBotSparkle 1.8s ease-in-out infinite;
        }
      `}</style>

      {isCustomUpload && avatarUrl ? (
        <div
          className={cn(
            "size-full overflow-hidden rounded-full border-2 border-white/80 bg-white shadow-sm",
            headMotionClass,
          )}
        >
          <img
            src={avatarUrl}
            alt="Chatbot avatar"
            className="size-full object-cover"
          />
        </div>
      ) : (
        <svg
          viewBox="0 0 64 64"
          className={cn("size-full overflow-visible", headMotionClass)}
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={`bg-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor={accentColor} />
              <stop offset="100%" stopColor={accentColor} stopOpacity="0.82" />
            </linearGradient>
          </defs>

          {/* Outer Soft Circle Badge */}
          <circle cx="32" cy="32" r="29" fill={`url(#bg-${uid})`} />
          <circle
            cx="32"
            cy="32"
            r="29"
            fill="none"
            stroke="rgba(255,255,255,0.35)"
            strokeWidth="2"
          />

          {/* Character-specific silhouette */}
          {character === "nova" && (
            <g>
              {/* Antenna */}
              <line
                x1="32"
                y1="7"
                x2="32"
                y2="13"
                stroke="#FFFFFF"
                strokeWidth="2.8"
                strokeLinecap="round"
              />
              <circle
                cx="32"
                cy="6"
                r="3.2"
                fill={mood === "thinking" ? "#FDE047" : "#FFFFFF"}
                className={animate ? "omni-bot-sparkle" : undefined}
              />
              {/* Side Ears */}
              <rect x="10" y="27" width="4" height="12" rx="2" fill="rgba(255,255,255,0.85)" />
              <rect x="50" y="27" width="4" height="12" rx="2" fill="rgba(255,255,255,0.85)" />
              {/* Head Card */}
              <rect x="14" y="13" width="36" height="36" rx="14" fill="#FFFFFF" />
              {/* Visor Screen */}
              <rect x="18" y="21" width="28" height="20" rx="9" fill="#0F172A" />
              {/* Eyes */}
              <g className={eyeAnimClass}>
                {isSmilingEyes ? (
                  <>
                    <path
                      d="M 22 30 Q 25 26 28 30"
                      fill="none"
                      stroke="#34D399"
                      strokeWidth="2.6"
                      strokeLinecap="round"
                    />
                    <path
                      d="M 36 30 Q 39 26 42 30"
                      fill="none"
                      stroke="#34D399"
                      strokeWidth="2.6"
                      strokeLinecap="round"
                    />
                  </>
                ) : (
                  <>
                    <circle cx="25" cy="29" r="3.1" fill="#34D399" />
                    <circle cx="26" cy="28" r="1" fill="#FFFFFF" />
                    <circle cx="39" cy="29" r="3.1" fill="#34D399" />
                    <circle cx="40" cy="28" r="1" fill="#FFFFFF" />
                  </>
                )}
              </g>
              {/* Mouth / Smile */}
              {mood === "thinking" ? (
                <circle cx="34" cy="36" r="1.9" fill="#94A3B8" />
              ) : (
                <path
                  d={
                    isSmilingEyes
                      ? "M 26 35 Q 32 40 38 35"
                      : "M 27 35.5 Q 32 38.5 37 35.5"
                  }
                  fill="none"
                  stroke="#FFFFFF"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
              )}
              {/* Blush cheeks on greeting/happy */}
              {isSmilingEyes && (
                <>
                  <circle cx="21.5" cy="33.5" r="2" fill="#FB7185" opacity="0.55" />
                  <circle cx="42.5" cy="33.5" r="2" fill="#FB7185" opacity="0.55" />
                </>
              )}
            </g>
          )}

          {character === "aria" && (
            <g>
              {/* Warm Concierge Headset Band */}
              <path
                d="M 15 30 A 17 17 0 0 1 49 30"
                fill="none"
                stroke="#FFFFFF"
                strokeWidth="3.2"
                strokeLinecap="round"
              />
              <rect x="11" y="27" width="5.5" height="11" rx="2.75" fill="#FFFFFF" />
              <rect x="47.5" y="27" width="5.5" height="11" rx="2.75" fill="#FFFFFF" />
              {/* Friendly Rounded Face */}
              <circle cx="32" cy="33" r="16.5" fill="#FFFDF9" />
              {/* Hair Wave */}
              <path
                d="M 16.5 29 C 20 18 40 16 47.5 28 C 42 23 26 22 16.5 29 Z"
                fill="#1E293B"
                opacity="0.88"
              />
              {/* Eyes */}
              <g className={eyeAnimClass}>
                {isSmilingEyes ? (
                  <>
                    <path
                      d="M 22.5 33 Q 25.5 29.5 28.5 33"
                      fill="none"
                      stroke="#0F172A"
                      strokeWidth="2.3"
                      strokeLinecap="round"
                    />
                    <path
                      d="M 35.5 33 Q 38.5 29.5 41.5 33"
                      fill="none"
                      stroke="#0F172A"
                      strokeWidth="2.3"
                      strokeLinecap="round"
                    />
                  </>
                ) : (
                  <>
                    <circle cx="25.5" cy="32.5" r="2.6" fill="#0F172A" />
                    <circle cx="26.3" cy="31.7" r="0.9" fill="#FFFFFF" />
                    <circle cx="38.5" cy="32.5" r="2.6" fill="#0F172A" />
                    <circle cx="39.3" cy="31.7" r="0.9" fill="#FFFFFF" />
                  </>
                )}
              </g>
              {/* Rosy cheeks */}
              <circle cx="21" cy="37" r="2.2" fill="#FDA4AF" opacity="0.7" />
              <circle cx="43" cy="37" r="2.2" fill="#FDA4AF" opacity="0.7" />
              {/* Mic Boom */}
              <path
                d="M 48 36 Q 45 43 37 42.5"
                fill="none"
                stroke="#CBD5E1"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
              {/* Smile */}
              {mood === "thinking" ? (
                <line
                  x1="29"
                  y1="39.5"
                  x2="35"
                  y2="39"
                  stroke="#0F172A"
                  strokeWidth="2.1"
                  strokeLinecap="round"
                />
              ) : (
                <path
                  d={
                    isSmilingEyes
                      ? "M 26 38 Q 32 43.5 38 38"
                      : "M 27.5 38.5 Q 32 41.5 36.5 38.5"
                  }
                  fill="none"
                  stroke="#0F172A"
                  strokeWidth="2.1"
                  strokeLinecap="round"
                />
              )}
            </g>
          )}

          {character === "koda" && (
            <g>
              {/* Cute Bear / Mascot Ears */}
              <circle cx="19" cy="18" r="6.5" fill="#FFFFFF" />
              <circle cx="19" cy="18" r="3.4" fill="#FDA4AF" opacity="0.75" />
              <circle cx="45" cy="18" r="6.5" fill="#FFFFFF" />
              <circle cx="45" cy="18" r="3.4" fill="#FDA4AF" opacity="0.75" />
              {/* Round Head */}
              <rect x="14" y="16" width="36" height="33" rx="16.5" fill="#FFFFFF" />
              {/* Snout Pad */}
              <ellipse cx="32" cy="38.5" rx="8.5" ry="6.2" fill="#F1F5F9" />
              {/* Nose */}
              <ellipse cx="32" cy="36" rx="2.6" ry="1.8" fill="#0F172A" />
              {/* Eyes */}
              <g className={eyeAnimClass}>
                {isSmilingEyes ? (
                  <>
                    <path
                      d="M 22 30 Q 25 26 28 30"
                      fill="none"
                      stroke="#0F172A"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                    />
                    <path
                      d="M 36 30 Q 39 26 42 30"
                      fill="none"
                      stroke="#0F172A"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                    />
                  </>
                ) : (
                  <>
                    <circle cx="25" cy="29.5" r="2.7" fill="#0F172A" />
                    <circle cx="25.8" cy="28.6" r="0.9" fill="#FFFFFF" />
                    <circle cx="39" cy="29.5" r="2.7" fill="#0F172A" />
                    <circle cx="39.8" cy="28.6" r="0.9" fill="#FFFFFF" />
                  </>
                )}
              </g>
              {/* Mouth */}
              {mood === "thinking" ? (
                <circle cx="34.5" cy="40.8" r="1.5" fill="#64748B" />
              ) : (
                <path
                  d={
                    isSmilingEyes
                      ? "M 27.5 39.5 Q 32 44 36.5 39.5"
                      : "M 28.5 39.8 Q 32 42.3 35.5 39.8"
                  }
                  fill="none"
                  stroke="#0F172A"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              )}
              {isSmilingEyes && (
                <>
                  <circle cx="19.5" cy="34.5" r="2.1" fill="#FB7185" opacity="0.45" />
                  <circle cx="44.5" cy="34.5" r="2.1" fill="#FB7185" opacity="0.45" />
                </>
              )}
            </g>
          )}

          {character === "pulse" && (
            <g>
              {/* Minimalist Floating Glowing Orb */}
              <circle cx="32" cy="32" r="18.5" fill="#FFFFFF" />
              <circle cx="32" cy="32" r="15" fill="#0F172A" />
              {/* Halo Ring */}
              <circle
                cx="32"
                cy="32"
                r="16.5"
                fill="none"
                stroke={accentColor}
                strokeOpacity="0.45"
                strokeWidth="1.5"
              />
              {/* Expressive Glowing LED Eyes */}
              <g className={eyeAnimClass}>
                {isSmilingEyes ? (
                  <>
                    <path
                      d="M 22.5 30 Q 25.5 25.5 28.5 30"
                      fill="none"
                      stroke="#38BDF8"
                      strokeWidth="2.8"
                      strokeLinecap="round"
                    />
                    <path
                      d="M 35.5 30 Q 38.5 25.5 41.5 30"
                      fill="none"
                      stroke="#38BDF8"
                      strokeWidth="2.8"
                      strokeLinecap="round"
                    />
                  </>
                ) : (
                  <>
                    <rect x="23" y="25.5" width="4.4" height="7" rx="2.2" fill="#38BDF8" />
                    <rect x="36.6" y="25.5" width="4.4" height="7" rx="2.2" fill="#38BDF8" />
                  </>
                )}
              </g>
              {/* Pulse Smile */}
              {mood === "thinking" ? (
                <g>
                  <circle cx="27" cy="37.5" r="1.4" fill="#94A3B8" />
                  <circle cx="32" cy="37.5" r="1.4" fill="#38BDF8" />
                  <circle cx="37" cy="37.5" r="1.4" fill="#94A3B8" />
                </g>
              ) : (
                <path
                  d={
                    isSmilingEyes
                      ? "M 26 36.5 Q 32 41.5 38 36.5"
                      : "M 27.5 37 Q 32 39.5 36.5 37"
                  }
                  fill="none"
                  stroke="#FFFFFF"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
              )}
            </g>
          )}

          {character === "pixel" && (
            <g>
              {/* Cute Retro Square Spark Companion */}
              <path
                d="M 48 11 L 49.4 14.2 L 52.6 15.6 L 49.4 17 L 48 20.2 L 46.6 17 L 43.4 15.6 L 46.6 14.2 Z"
                fill="#FEF08A"
                className={animate ? "omni-bot-sparkle" : undefined}
              />
              <rect x="15" y="16" width="34" height="32" rx="9" fill="#FFFFFF" />
              <rect x="19" y="20" width="26" height="22" rx="6" fill="#1E293B" />
              {/* Pixel Eyes */}
              <g className={eyeAnimClass}>
                {isSmilingEyes ? (
                  <>
                    <path
                      d="M 22.5 30 L 25.5 27.2 L 28.5 30"
                      fill="none"
                      stroke="#A7F3D0"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <path
                      d="M 35.5 30 L 38.5 27.2 L 41.5 30"
                      fill="none"
                      stroke="#A7F3D0"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </>
                ) : (
                  <>
                    <rect x="23" y="26.5" width="4.5" height="5.5" rx="1.4" fill="#A7F3D0" />
                    <rect x="36.5" y="26.5" width="4.5" height="5.5" rx="1.4" fill="#A7F3D0" />
                  </>
                )}
              </g>
              {/* Smile */}
              {mood === "thinking" ? (
                <rect x="29" y="35.5" width="6" height="2.2" rx="1.1" fill="#94A3B8" />
              ) : (
                <path
                  d={
                    isSmilingEyes
                      ? "M 26 35 Q 32 39.5 38 35"
                      : "M 27.5 35.5 Q 32 38 36.5 35.5"
                  }
                  fill="none"
                  stroke="#FFFFFF"
                  strokeWidth="2.1"
                  strokeLinecap="round"
                />
              )}
            </g>
          )}
        </svg>
      )}
    </div>
  );
}
