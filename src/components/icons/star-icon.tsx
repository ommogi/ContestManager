"use client";

import { forwardRef, useImperativeHandle, useCallback, useEffect } from "react";
import type { AnimatedIconHandle, AnimatedIconProps } from "./types";
import { motion, useAnimate } from "motion/react";

export interface StarIconProps extends AnimatedIconProps {}

const STAR_PATH =
  "M 12 2 L 15.09 8.26 L 22 9.27 L 17 14.14 L 18.18 21.02 L 12 17.77 L 5.82 21.02 L 7 14.14 L 2 9.27 L 8.91 8.26 Z";

export const StarIcon = forwardRef<AnimatedIconHandle, StarIconProps>(
  (
    {
      size = 24,
      color = "currentColor",
      strokeWidth = 1.25,
      className = "",
      trigger = "hover",
      filled: filledProp = false,
      originalColor = false,
      onClick,
      cutoutColor: _cutoutColor,
      ...props
    },
    ref,
  ) => {
    // Light is the solid artwork in one soft tone, with no outline.
    const isLightTone = filledProp === "light";
    const filled = (isLightTone ? "dark" : filledProp) as typeof filledProp;
    // Solid and Light fill fully; Colour keeps the artwork's own tones.
    const isFullFill = (filled === "dark" || filled === true) && !originalColor;
    const [scope, animate] = useAnimate();

    const start = useCallback(async () => {
      if (!scope.current) return;
      // 1. Jeweled Star Torsion Swell & 72° Point Indexing (Exact 5-fold symmetry)
      const starAnim = animate(
        ".star-core",
        {
          scale: [1, 0.88, 1.25, 0.96, 1.04, 1],
          rotate: [0, -12, 78, 70, 72],
        },
        {
          duration: 0.78,
          ease: "easeInOut",
          times: [0, 0.16, 0.52, 0.75, 0.88, 1],
        },
      );

      // 2. Diamond Flare 1 (Top-Right Vertex)
      const flare1Anim = animate(
        ".star-flare-1",
        {
          scale: [0, 1.3, 0],
          opacity: [0, 1, 0],
          x: [0, 3, 5],
          y: [0, -3, -5],
        },
        {
          duration: 0.48,
          delay: 0.28,
          ease: "easeOut",
        },
      );

      // 3. Diamond Flare 2 (Top-Left Vertex)
      const flare2Anim = animate(
        ".star-flare-2",
        {
          scale: [0, 1.2, 0],
          opacity: [0, 1, 0],
          x: [0, -3, -5],
          y: [0, -2, -4],
        },
        {
          duration: 0.48,
          delay: 0.32,
          ease: "easeOut",
        },
      );

      await Promise.all([starAnim, flare1Anim, flare2Anim]);
    }, [animate]);

    const stop = useCallback(() => {
      if (!scope.current) return;
      try {
       animate(
        ".star-core",
        { scale: 1, rotate: 0 },
        { type: "spring", stiffness: 360, damping: 24, mass: 0.5 },
      );
      animate(
        ".star-flare-1, .star-flare-2",
        { scale: 0, opacity: 0 },
        { duration: 0.15 },
      );
      } catch {}
    }, [animate]);

    useImperativeHandle(ref, () => ({
      startAnimation: start,
      stopAnimation: stop,
    }));

    useEffect(() => {
      if (trigger !== "loop") return;
      start();
      const id = setInterval(() => start(), 1800);
      return () => {
        clearInterval(id);
        stop();
      };
    }, [trigger, start, stop]);

    const handleClick = (e: React.MouseEvent<SVGSVGElement>) => {
      if (trigger === "click") {
        start();
      }
      onClick?.(e);
    };

    return (
      <motion.svg
        ref={scope}
        xmlns="http://www.w3.org/2000/svg"
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        className={`inline-block select-none cursor-pointer ${className}`}
        onHoverStart={trigger === "hover" ? start : undefined}
        onHoverEnd={trigger === "hover" ? stop : undefined}
        onClick={handleClick}
        style={{ overflow: "visible" }}
        {...props}
      >
        <g opacity={isLightTone ? 0.28 : undefined}>
        {/* Diamond Flare Sparkles */}
        <motion.path
          className="star-flare-1"
          d="M 20 5 C 20 5.6 20.3 6 21 6 C 20.3 6 20 6.4 20 7 C 20 6.4 19.7 6 19 6 C 19.7 6 20 5.6 20 5 Z"
          fill={color}
          stroke="none"
          initial={{ scale: 0, opacity: 0 }}
          style={{ transformOrigin: "20px 6px" }}
        />
        <motion.path
          className="star-flare-2"
          d="M 4 5 C 4 5.6 4.3 6 5 6 C 4.3 6 4 6.4 4 7 C 4 6.4 3.7 6 3 6 C 3.7 6 4 5.6 4 5 Z"
          fill={color}
          stroke="none"
          initial={{ scale: 0, opacity: 0 }}
          style={{ transformOrigin: "4px 6px" }}
        />

        {/* Master Star Body (Hinged at exact center of mass 12px, 12px) */}
        <motion.g
          className="star-core"
          style={{
            transformBox: "view-box",
            transformOrigin: "12px 12.5px",
            willChange: "transform",
          }}
        >
          <path
            d={STAR_PATH}
            fill={filled ? color : "none"} fillOpacity={isFullFill ? 1 : filled === "light" ? 0.22 : 1}
          />
        </motion.g>
        </g>
      </motion.svg>
    );
  },
);

StarIcon.displayName = "StarIcon";
export default StarIcon;
