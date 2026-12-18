"use client";

import { forwardRef, useImperativeHandle, useCallback, useEffect } from "react";
import type { AnimatedIconHandle, AnimatedIconProps } from "./types";
import { motion, useAnimate } from "motion/react";

export interface HistoryIconProps extends AnimatedIconProps {}

export const HistoryIcon = forwardRef<AnimatedIconHandle, HistoryIconProps>(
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

      // 1. Outer rewind arc + arrow snaps counter-clockwise
      const arcAnim = animate(
        ".history-rewind-arc",
        {
          rotate: [0, -32, 6, 0],
        },
        {
          duration: 0.8,
          times: [0, 0.45, 0.78, 1],
          ease: [0.22, 1, 0.36, 1],
        },
      );

      // 2. Minute hand spins a full -360 deg backward in time
      const minuteAnim = animate(
        ".history-hand-minute",
        {
          rotate: [0, -360],
        },
        {
          duration: 0.8,
          ease: [0.22, 1, 0.36, 1],
        },
      );

      // 3. Hour hand rewinds proportionally
      const hourAnim = animate(
        ".history-hand-hour",
        {
          rotate: [0, -90, 0],
        },
        {
          duration: 0.8,
          ease: [0.22, 1, 0.36, 1],
        },
      );

      await Promise.all([arcAnim, minuteAnim, hourAnim]);
    }, [animate, scope]);

    const stop = useCallback(() => {
      if (!scope.current) return;

      try {
       animate(
        ".history-rewind-arc, .history-hand-minute, .history-hand-hour",
        { rotate: 0 },
        { type: "spring", stiffness: 340, damping: 24 },
      );
      } catch {}
    }, [animate, scope]);

    useImperativeHandle(ref, () => ({
      startAnimation: start,
      stopAnimation: stop,
    }));

    useEffect(() => {
      if (trigger !== "loop") return;
      start();
      const id = setInterval(() => start(), 2000);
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

    const isSolidDark =
      (filled === "dark" || filled === true) && !originalColor;
    const isLightFill = filled === "light" && !originalColor;
    const cutoutColor = "var(--snapicon-cutout, var(--card, #FFFFFF))";
    const mainColor = originalColor ? "#2563EB" : color;
    const handColor = isSolidDark
      ? cutoutColor
      : originalColor
        ? "#1D4ED8"
        : color;

    return (
      <motion.svg
        ref={scope}
        xmlns="http://www.w3.org/2000/svg"
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke={mainColor}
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
        {/* Inner Clock Face Disc (Avoids open-arc chord fill glitch in dark/filled mode) */}
        {(filled || originalColor) && (
          <circle
            cx="12"
            cy="12"
            r="6.8"
            fill={mainColor}
            fillOpacity={isFullFill ? 1 : isSolidDark ? 1 : originalColor ? 0.14 : isLightFill ? 0.18 : 0}
            stroke="none"
          />
        )}

        {/* Counter-Clockwise Rewind Track & Arrowhead */}
        <motion.g
          className="history-rewind-arc"
          style={{
            transformBox: "view-box",
            originX: "12px", originY: "12px",
            willChange: "transform",
          }}
        >
          <path
            d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"
            stroke={mainColor}
            fill="none"
          />
          <path d="M3 3v5h5" stroke={mainColor} fill="none" />
        </motion.g>

        {/* Clock Hands (Cutout in dark mode so they stand out cleanly against the filled face) */}
        <motion.line
          className="history-hand-minute"
          x1="12"
          y1="12"
          x2="12"
          y2="7.5"
          stroke={handColor}
          strokeWidth={strokeWidth}
          data-cutout={isSolidDark ? "stroke" : undefined}
          style={{
            transformBox: "view-box",
            originX: "12px", originY: "12px",
            willChange: "transform",
          }}
        />
        <motion.line
          className="history-hand-hour"
          x1="12"
          y1="12"
          x2="15.4"
          y2="13.8"
          stroke={handColor}
          strokeWidth={strokeWidth}
          data-cutout={isSolidDark ? "stroke" : undefined}
          style={{
            transformBox: "view-box",
            originX: "12px", originY: "12px",
            willChange: "transform",
          }}
        />

        {/* Center Pivot Pin */}
        <circle
          cx="12"
          cy="12"
          r="0.9"
          fill={handColor}
          stroke="none"
          data-cutout={isSolidDark ? "fill" : undefined}
        />
        </g>
      </motion.svg>
    );
  },
);

HistoryIcon.displayName = "HistoryIcon";
export default HistoryIcon;
