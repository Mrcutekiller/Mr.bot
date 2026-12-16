import { useEffect, useState } from "react";

import { BODY_PATH } from "./AnimatedBotLogo";
import { MASCOT_POSES, type BotMascotMood, type MascotPose } from "./mascot-poses";

/** The real Mr.bot silhouette, the same path the app's logo is drawn from, so the character on the sheet and the logo
 * in the app are the same shape. Its own bounds are x -156..870, y 104..1144; it is squashed a little horizontally so
 * it reads as the sheet's tall rounded triangle rather than a wide flat one. */
const BODY = BODY_PATH;
const BODY_CX = 361;
const BODY_CY = 623;
const SCALE_X = 0.86;
const SCALE_Y = 0.86;

/** Where the silhouette lands in the 1024 frame: x 235..789, y 260..988. Every limb hangs off these, so the rig stays
 * attached to the body instead of drifting. */
const BODY_LEFT = 51;
const BODY_RIGHT = 950;
const BODY_TOP = 200;
const BODY_BOTTOM = 1050;

/** Slate rather than the sheet's near-black navy: the limbs have to stay readable on the app's dark panels too. */
const LIMB = "#3b4a6b";
const LIMB_LIGHT = "#5f7398";
const LIMB_RIM = "#93a6c9";
const SHELL_SHADE = "#c9d2e0";
const EYE = "#0d1a13";
const IRIS = "#3ecf8e";

/** Arms come out of the sides at mid-height, legs out of the base, both drawn over the body so a raised arm is never
 * swallowed by the silhouette. */
const SHOULDER_Y = BODY_TOP + 300;
const SHOULDER_X = BODY_LEFT + 96;
const HIP_Y = BODY_BOTTOM - 120;
const HIP_X = 470;

function Arm({ side, pose }: { side: "left" | "right"; pose: { rotate: number; lift: number } }) {
  const x = side === "left" ? SHOULDER_X : BODY_RIGHT - 96;
  const dir = side === "left" ? 1 : -1;
  return (
    <g
      transform={`translate(${x} ${SHOULDER_Y}) rotate(${pose.rotate * dir}) translate(0 ${-pose.lift})`}
      style={{ transition: "transform 420ms cubic-bezier(.22,1,.36,1)" }}
    >
      <rect x={-33} y={-44} width={66} height={170} rx={33} fill={LIMB} stroke={LIMB_RIM} strokeWidth={6} />
      <rect x={-33} y={-44} width={24} height={170} rx={12} fill={LIMB_LIGHT} opacity={0.9} />
      <circle cx={0} cy={150} r={54} fill="#ffffff" stroke="#a9b6cb" strokeWidth={7} />
    </g>
  );
}

function Leg({ side, pose }: { side: "left" | "right"; pose: { rotate: number; lift: number } }) {
  const x = side === "left" ? HIP_X : 1024 - HIP_X;
  const dir = side === "left" ? 1 : -1;
  return (
    <g
      transform={`translate(${x} ${HIP_Y}) rotate(${pose.rotate * dir}) translate(0 ${-pose.lift})`}
      style={{ transition: "transform 420ms cubic-bezier(.22,1,.36,1)" }}
    >
      <rect x={-34} y={-56} width={68} height={182} rx={34} fill={LIMB} stroke={LIMB_RIM} strokeWidth={6} />
      <ellipse cx={0} cy={158} rx={62} ry={38} fill="#ffffff" stroke="#a9b6cb" strokeWidth={7} />
    </g>
  );
}

function Face({ pose, talking }: { pose: MascotPose; talking: boolean }) {
  const { open, smile, jaw, brow, lookUp } = pose.face;
  const eyeRy = 56 * open;
  const eyeShift = -lookUp * 16;
  const openJaw = talking ? Math.max(jaw, 16) : jaw;
  const eyeY = BODY_TOP + 270;
  return (
    <g>
      {[-1, 1].map((side) => (
        <g key={side} transform={`translate(${512 + side * 82} ${eyeY + eyeShift})`}>
          <ellipse rx={44} ry={Math.max(5, eyeRy)} fill={IRIS} />
          <ellipse rx={Math.max(6, 44 * open * 0.62)} ry={Math.max(4, eyeRy * 0.76)} fill={EYE} />
          {open > 0.35 && <circle cx={-13} cy={-eyeRy * 0.44} r={10} fill="#ffffff" opacity={0.95} />}
        </g>
      ))}
      <g transform={`translate(512 ${BODY_TOP + 320})`}>
        {openJaw > 6 ? (
          <ellipse cy={openJaw / 2} rx={34 + smile * 8} ry={openJaw} fill={EYE} />
        ) : (
          <path d={`M -44 0 Q 0 ${smile * 24} 44 0`} fill="none" stroke={EYE} strokeWidth={16} strokeLinecap="round" />
        )}
      </g>
      {Math.abs(brow) > 0.05 && (
        <g stroke={EYE} strokeWidth={12} strokeLinecap="round" fill="none">
          <path d={`M 402 ${eyeY - 74 - brow * 15} Q 436 ${eyeY - 83 - brow * 21} 470 ${eyeY - 74 + brow * 9}`} />
          <path d={`M 554 ${eyeY - 74 + brow * 9} Q 588 ${eyeY - 83 - brow * 21} 622 ${eyeY - 74 - brow * 15}`} />
        </g>
      )}
    </g>
  );
}

/** The Mr.bot character: the app's own silhouette, posed rather than redrawn, so every state is the same character
 * leaning, lifting a limb or changing its face. It holds still when the person has asked for reduced motion. */
export function Mascot({
  mood = "idle",
  size = 96,
  talking = false,
  className = "",
}: {
  mood?: BotMascotMood;
  size?: number;
  talking?: boolean;
  className?: string;
}) {
  const pose = MASCOT_POSES[mood];
  const [beat, setBeat] = useState(0);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || pose.beat <= 0) return;
    const id = window.setInterval(() => setBeat((b) => b + 1), pose.beat * 1000);
    return () => window.clearInterval(id);
  }, [pose.beat]);

  const float = pose.float + (beat % 2 === 0 ? 0 : 4);
  const id = `mascot-${mood}`;

  return (
    <div className={`inline-flex shrink-0 ${className}`} style={{ width: size, height: size }} data-mascot-mood={mood}>
      <svg viewBox="-60 120 1144 1040" className="h-full w-full" role="img" aria-label={`Mr.bot ${mood}`}>
        <defs>
          <linearGradient id={`${id}-shell`} x1="24%" y1="2%" x2="78%" y2="98%">
            <stop offset="0" stopColor="#ffffff" />
            <stop offset="0.58" stopColor="#f6f8fb" />
            <stop offset="1" stopColor="#d3dae6" />
          </linearGradient>
        </defs>
        <g
          transform={`translate(0 ${-float}) rotate(${pose.lean} 512 600)`}
          style={{ transition: "transform 520ms cubic-bezier(.22,1,.36,1)" }}
        >
          <g transform={`translate(512 ${BODY_CY}) scale(${SCALE_X} ${SCALE_Y}) translate(${-BODY_CX} ${-BODY_CY})`}>
            <path d={BODY} fill={`url(#${id}-shell)`} stroke={SHELL_SHADE} strokeWidth={18} />
          </g>
          <Leg side="left" pose={pose.leftLeg} />
          <Leg side="right" pose={pose.rightLeg} />
          <Arm side="left" pose={pose.leftArm} />
          <Arm side="right" pose={pose.rightArm} />
          <Face pose={pose} talking={talking} />
        </g>
      </svg>
    </div>
  );
}
