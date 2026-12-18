"use client";

import { forwardRef, useImperativeHandle, useCallback, useEffect } from "react";
import type { AnimatedIconHandle, AnimatedIconProps } from "./types";
import { motion, useAnimate } from "motion/react";

export interface EyeIconProps extends AnimatedIconProps {}

export const EyeIcon = forwardRef<AnimatedIconHandle, EyeIconProps>(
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
    const isSolidDark = (filled === "dark" || filled === true) || originalColor;
    const isLight = filled === "light";
    const isFilled = Boolean(filled);
    const pupilColor = isSolidDark ? "var(--snapicon-cutout, var(--color-card, #FFFFFF))" : color;

    const start = useCallback(async () => {
      if (!scope.current) return;
      // Eyelid contours squeeze down in a natural biological blink
      animate(
        ".eye-contour",
        {
          scaleY: [1, 0.08, 1.15, 0.95, 1],
        },
        {
          duration: 0.52,
          ease: "easeInOut",
        },
      );

      // Pupil contracts during blink, then shifts horizontally to refocus
      animate(
        ".eye-pupil",
        {
          scale: [1, 0.3, 1.2, 1],
          x: [0, 2, -1.5, 0],
        },
        {
          duration: 0.52,
          ease: "easeInOut",
        },
      );
    }, [animate]);

    const stop = useCallback(() => {
      if (!scope.current) return;
      try {
       animate(".eye-contour", { scaleY: 1 }, { type: "spring", stiffness: 300, damping: 24 });
      animate(".eye-pupil", { scale: 1, x: 0 }, { type: "spring", stiffness: 300, damping: 24 });
      } catch {}
    }, [animate]);

    useImperativeHandle(ref, () => ({
      startAnimation: start,
      stopAnimation: stop,
    }));

    // trigger="loop": replay continuously until unmounted or trigger changes
    useEffect(() => {
      if (trigger !== "loop") return;
      start();
      const id = setInterval(() => start(), 1800);
      return () => {
        clearInterval(id);
        stop();
      };
    }, [trigger, start, stop]);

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
        className={`inline-block select-none ${className}`}
        onHoverStart={trigger === "hover" ? start : undefined}
        onHoverEnd={trigger === "hover" ? stop : undefined}
        onClick={(e: React.MouseEvent<SVGSVGElement>) => {
          if (trigger === "click") start();
          onClick?.(e);
        }}
        style={{ overflow: "visible" }}
        {...props}
      >
        <g opacity={isLightTone ? 0.28 : undefined}>
        {/* Outer Eyelid Shape */}
        <motion.path
          className="eye-contour"
          d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"
          fill={isFilled ? color : "none"}
          fillOpacity={isFullFill ? 1 : isLight ? 0.22 : 1}
          stroke={color}
          strokeWidth={strokeWidth}
          style={{ transformBox: "view-box", originX: "12px", originY: "12px" }}
        />

        {/* Dynamic Pupil - Dark in light state, cutout in solid dark */}
        <motion.circle
          className="eye-pupil"
          cx="12"
          cy="12"
          r="3"
          fill={isLight ? color : isSolidDark ? pupilColor : "none"}
          stroke={pupilColor}
          strokeWidth={strokeWidth}
          data-cutout={isSolidDark ? "both" : undefined}
          style={{ transformBox: "view-box", originX: "12px", originY: "12px" }}
        />
        </g>
      </motion.svg>
    );
  },
);

EyeIcon.displayName = "EyeIcon";
export default EyeIcon;
