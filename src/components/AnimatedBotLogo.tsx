import { useRef, useState, type PointerEvent as ReactPointerEvent } from "react";

// Outer body silhouette of public/app-icon.svg (without the static eye/mouth cutouts so eyes & mouth can animate independently).
export const BODY_PATH =
  "M 855.02 307.86 C 853.52 311.72 852.03 315.58 850.54 319.44 C 847.65 326.93 844.71 334.40 841.76 341.87 C 836.84 354.31 832.20 366.84 827.57 379.39 C 821.95 394.57 816.25 409.71 810.56 424.86 C 805.83 437.46 801.11 450.05 796.40 462.65 C 787.38 486.76 778.27 510.81 768.83 534.76 C 763.60 548.10 758.73 561.55 753.95 575.06 C 749.45 587.42 744.60 599.64 739.78 611.88 C 735.43 622.96 731.25 634.06 727.28 645.28 C 721.93 660.40 716.12 675.31 710.24 690.23 C 705.89 701.30 701.71 712.41 697.74 723.63 C 693.08 736.80 688.09 749.80 682.97 762.80 C 676.91 778.19 671.13 793.65 665.60 809.25 C 653.91 841.70 641.59 873.92 628.95 906.00 C 623.71 919.35 618.85 932.79 614.07 946.31 C 609.57 958.67 604.72 970.89 599.90 983.13 C 595.55 994.20 591.37 1005.31 587.40 1016.53 C 553.14 1112.62 553.14 1112.62 516.31 1130.67 C 484.93 1144.17 457.26 1148.81 424.19 1137.67 C 400.29 1127.05 375.46 1112.10 364.88 1086.92 C 364.25 1085.10 363.61 1083.28 362.96 1081.41 C 362.22 1079.31 361.48 1077.21 360.72 1075.05 C 359.54 1071.62 359.54 1071.62 358.33 1068.13 C 357.48 1065.70 356.63 1063.28 355.75 1060.79 C 353.91 1055.53 352.07 1050.26 350.24 1045.00 C 347.33 1036.64 344.40 1028.28 341.47 1019.93 C 333.12 996.17 324.81 972.41 316.52 948.64 C 311.44 934.09 306.34 919.55 301.23 905.02 C 299.29 899.50 297.37 893.99 295.45 888.47 C 270.91 817.76 240.19 757.92 170.76 721.70 C 153.30 713.50 134.62 708.21 116.24 702.53 C 101.98 698.05 87.84 693.23 73.67 688.47 C 50.38 680.71 27.06 673.07 3.70 665.52 C -1.79 663.74 -7.29 661.95 -12.78 660.17 C -23.39 656.72 -34.01 653.33 -44.64 649.96 C -82.46 637.86 -119.55 625.93 -140.31 589.31 C -154.81 554.43 -162.14 524.71 -148.01 488.11 C -134.11 458.09 -112.06 437.84 -81.52 425.66 C -78.53 424.47 -75.54 423.27 -72.47 422.04 C -69.20 420.74 -65.93 419.44 -62.56 418.10 C -59.04 416.70 -55.53 415.30 -52.02 413.89 C -42.38 410.04 -32.74 406.21 -23.10 402.37 C -12.74 398.25 -2.38 394.11 7.98 389.97 C 32.87 380.04 57.78 370.12 82.69 360.20 C 94.40 355.54 106.10 350.87 117.81 346.21 C 121.30 344.82 121.30 344.82 124.87 343.40 C 129.59 341.52 134.31 339.63 139.04 337.75 C 150.99 332.99 162.93 328.23 174.88 323.47 C 177.26 322.52 179.65 321.57 182.10 320.59 C 196.72 314.77 211.34 308.95 225.96 303.13 C 287.71 278.54 349.42 253.88 411.11 229.15 C 439.23 217.88 467.36 206.64 495.49 195.39 C 518.02 186.39 540.53 177.37 563.04 168.32 C 578.42 162.13 593.81 155.98 609.20 149.84 C 618.02 146.33 626.84 142.80 635.64 139.24 C 739.26 97.41 739.26 97.41 793.85 115.12 C 875.04 150.01 884.06 234.58 855.02 307.86 Z";

export type BotMascotMood = "idle" | "wrong" | "right" | "thinking" | "speaking";

export function AnimatedBotLogo({
  size = 56,
  speaking = false,
  interactive = true,
  showTile = true,
  mood = "idle",
  teaching = false,
  className = "",
}: {
  size?: number;
  speaking?: boolean;
  interactive?: boolean;
  showTile?: boolean;
  mood?: BotMascotMood;
  teaching?: boolean;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [motion, setMotion] = useState({ lookX: 0, lookY: 0, tiltX: 0, tiltY: 0 });

  const isWrong = mood === "wrong";
  const isRight = mood === "right";
  const isThinking = mood === "thinking";
  const eyeOffset = isThinking ? { x: 14, y: -18 } : { x: motion.lookX, y: motion.lookY };
  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!interactive || typeof window === "undefined" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const rect = ref.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return;
    const x = Math.max(-1, Math.min(1, ((event.clientX - rect.left) / rect.width - 0.5) * 2));
    const y = Math.max(-1, Math.min(1, ((event.clientY - rect.top) / rect.height - 0.5) * 2));
    setMotion({
      lookX: Math.round(x * 12),
      lookY: Math.round(y * 10),
      tiltX: Math.round(-y * (showTile ? 11 : 18)),
      tiltY: Math.round(x * (showTile ? 14 : 22)),
    });
  };
  const resetPointer = () => setMotion({ lookX: 0, lookY: 0, tiltX: 0, tiltY: 0 });
  const ringClass = !showTile
    ? ""
    : isWrong
    ? "border-rose-500/70 ring-2 ring-rose-500/35 mrbot-wrong-shake"
    : isRight
      ? "border-[#3ecf8e]/70 ring-2 ring-[#3ecf8e]/30 mrbot-right-bounce"
      : "border-white/15 hover:border-[#3ecf8e]/50";

  return (
    <div
      ref={ref}
      onPointerMove={interactive ? handlePointerMove : undefined}
      onPointerLeave={interactive ? resetPointer : undefined}
      style={{
        width: size,
        height: size,
        transform: `perspective(800px) rotateX(${motion.tiltX}deg) rotateY(${motion.tiltY}deg)`,
        transformStyle: "preserve-3d",
        willChange: interactive ? "transform" : undefined,
      }}
      className={`relative inline-flex shrink-0 items-center justify-center transition-[transform,border-color,box-shadow] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
        showTile ? "rounded-2xl border bg-[#181818] shadow-2xl" : "overflow-visible bg-transparent shadow-none"
      } ${ringClass} ${className}`}
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 1024 1024"
        role="img"
        aria-label={teaching ? "Mr.bot teaching mascot with arms and legs" : isWrong ? "Mr.bot shocked reaction mascot" : "Mr.bot interactive 3D mascot"}
        data-teaching={teaching ? "true" : "false"}
        className={`mrbot-logo-idle-motion h-full w-full ${showTile ? "rounded-2xl" : "overflow-visible"}`}
      >
        <defs>
          <clipPath id="mrbot-anim-tile">
            <rect width="1024" height="1024" rx="224" />
          </clipPath>
          <linearGradient id="mrbot-anim-grey" x1="18%" y1="10%" x2="84%" y2="94%">
            <stop offset="0" stopColor="#FFFFFF" />
            <stop offset="0.28" stopColor="#E6E8EB" />
            <stop offset="0.58" stopColor="#B7BBC2" />
            <stop offset="0.82" stopColor="#848A94" />
            <stop offset="1" stopColor="#5B616B" />
          </linearGradient>
          <filter id="mrbot-anim-depth" x="-30%" y="-25%" width="170%" height="175%">
            <feDropShadow dx="0" dy="18" stdDeviation="16" floodColor="#000000" floodOpacity="0.64" />
          </filter>
        </defs>

        <g clipPath={showTile ? "url(#mrbot-anim-tile)" : undefined}>
          {showTile ? <rect width={1024} height={1024} fill="#000000" /> : null}
          {teaching && (
            <g className="mrbot-teaching-limbs" fill="none" stroke="#B7BBC2" strokeWidth="34" strokeLinecap="round" strokeLinejoin="round">
              <path className="mrbot-teaching-arm mrbot-teaching-arm-left" d="M 168 610 Q 92 678 132 770" />
              <path className="mrbot-teaching-arm mrbot-teaching-arm-right" d="M 820 602 Q 914 570 904 470" />
              <path className="mrbot-teaching-leg mrbot-teaching-leg-left" d="M 382 1002 Q 352 930 365 862" />
              <path className="mrbot-teaching-leg mrbot-teaching-leg-right" d="M 584 1002 Q 626 930 606 862" />
              <circle className="mrbot-teaching-hand mrbot-teaching-hand-left" cx="130" cy="778" r="34" fill="#DCE0E5" />
              <circle className="mrbot-teaching-hand mrbot-teaching-hand-right" cx="904" cy="460" r="34" fill="#DCE0E5" />
              <path d="M 98 1000 Q 142 978 188 1000" />
              <path d="M 780 1000 Q 826 978 872 1000" />
            </g>
          )}
          {!showTile ? <path fill="#41464F" d={BODY_PATH} transform="translate(0 26)" /> : null}
          <path
            fill="url(#mrbot-anim-grey)"
            d={BODY_PATH}
            filter={showTile ? undefined : "url(#mrbot-anim-depth)"}
            stroke={showTile ? undefined : "#F4F4F5"}
            strokeOpacity={showTile ? undefined : "0.18"}
            strokeWidth={showTile ? undefined : "8"}
          />

          {/* Expressive Eyebrows on wrong/thinking reactions */}
          {isWrong && (
            <g stroke="#0B0D10" strokeWidth="28" strokeLinecap="round" fill="none">
              <path d="M 278 424 Q 345 385 415 446" />
              <path d="M 505 466 Q 575 418 648 456" />
            </g>
          )}
          {isThinking && (
            <g stroke="#0B0D10" strokeWidth="22" strokeLinecap="round" fill="none">
              <path d="M 290 432 Q 350 404 404 426" />
              <path d="M 516 462 Q 574 454 628 468" />
            </g>
          )}

          {/* Animated Eyes (blink + pointer tracking + reaction expressions) */}
          <g style={{ transform: `translate(${eyeOffset.x}px, ${eyeOffset.y}px)` }}>
            {isRight ? (
              <g fill="none" stroke="#0B0D10" strokeWidth="32" strokeLinecap="round">
                <path d="M 292 528 Q 347 458 402 528" />
                <path d="M 514 564 Q 569 494 624 564" />
                <circle cx="347" cy="512" r="12" fill="#3ECF8E" stroke="none" />
                <circle cx="569" cy="548" r="12" fill="#3ECF8E" stroke="none" />
              </g>
            ) : (
              <>
                <g className={isWrong ? "" : "mrbot-eye-blink"} style={{ transformOrigin: "347px 521px" }}>
                  <ellipse
                    cx="347"
                    cy="521"
                    rx={isWrong ? 56 : 46}
                    ry={isWrong ? 92 : 79}
                    transform="rotate(10 347 521)"
                    fill="#0B0D10"
                  />
                  <circle
                    cx={isWrong ? 356 : 362}
                    cy={isWrong ? 506 : 488}
                    r={isWrong ? 18 : 14}
                    fill={isWrong ? "#FB7185" : "#3ECF8E"}
                    fillOpacity="0.95"
                  />
                  {isWrong && <circle cx="362" cy="500" r="6" fill="#FFFFFF" />}
                </g>
                <g className={isWrong ? "" : "mrbot-eye-blink"} style={{ transformOrigin: "569px 557px" }}>
                  <ellipse
                    cx="569"
                    cy="557"
                    rx={isWrong ? 55 : 45}
                    ry={isWrong ? 92 : 79}
                    transform="rotate(10 569 557)"
                    fill="#0B0D10"
                  />
                  <circle
                    cx={isWrong ? 578 : 584}
                    cy={isWrong ? 542 : 524}
                    r={isWrong ? 18 : 14}
                    fill={isWrong ? "#FB7185" : "#3ECF8E"}
                    fillOpacity="0.95"
                  />
                  {isWrong && <circle cx="584" cy="536" r="6" fill="#FFFFFF" />}
                </g>
              </>
            )}
          </g>

          {/* Animated Mouth */}
          <g
            className={speaking ? "mrbot-mouth-talk" : ""}
            style={{ transformOrigin: "431px 704px" }}
          >
            {isWrong ? (
              <>
                <ellipse cx="431" cy="726" rx="46" ry="54" fill="#0B0D10" />
                <ellipse cx="431" cy="744" rx="24" ry="18" fill="#FB7185" fillOpacity="0.45" />
              </>
            ) : isRight ? (
              <path
                d="M 358 686 Q 431 762 504 696"
                fill="none"
                stroke="#0B0D10"
                strokeWidth="32"
                strokeLinecap="round"
              />
            ) : (
              <>
                <path
                  d="M 378 693 Q 431 720 484 710"
                  fill="none"
                  stroke="#0B0D10"
                  strokeWidth="30"
                  strokeLinecap="round"
                />
                {speaking ? (
                  <ellipse cx="431" cy="708" rx="34" ry="22" fill="#0B0D10" />
                ) : null}
              </>
            )}
          </g>

          {/* Reaction sweat / disbelief accent when wrong */}
          {isWrong && (
            <path
              d="M 790 250 C 818 298 836 334 836 364 C 836 390 816 410 790 410 C 764 410 744 390 744 364 C 744 334 762 298 790 250 Z"
              fill="#38BDF8"
              fillOpacity="0.88"
            />
          )}
        </g>
      </svg>
    </div>
  );
}
