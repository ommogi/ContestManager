"use client";

import { forwardRef, useImperativeHandle, useCallback, useEffect } from "react";
import type { AnimatedIconHandle, AnimatedIconProps } from "./types";
import { motion, useAnimate } from "motion/react";

export interface CalendarCheckIconProps extends AnimatedIconProps {}

export const CalendarCheckIcon = forwardRef<
  AnimatedIconHandle,
  CalendarCheckIconProps
>(
  (
    {
      size = 24,
      color = "currentColor",
      strokeWidth = 1.25,
      className = "",
      trigger = "hover",
      filled: filledProp = false,
      originalColor = false,
      cutoutColor,
      onClick,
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
    const headerStroke = originalColor ? "#DC2626" : color;
    const sheetStroke = originalColor ? "#475569" : color;
    const pinColor = originalColor ? "#94A3B8" : color;
    const checkColor = originalColor ? "#10B981" : color;

    const start = useCallback(async () => {
      if (!scope.current) return;

      // 1. Calendar frame gives an affirmation confirmation nod
      const frameAnim = animate(
        ".calendar-check-frame",
        {
          y: [0, -2, 0.8, -0.3, 0],
          scale: [1, 1.02, 0.98, 1],
        },
        {
          duration: 0.75,
          ease: "easeInOut",
          times: [0, 0.25, 0.55, 0.8, 1],
        },
      );

      // 2. Confirmed checkmark draws in dynamically and springs into place
      const checkAnim = animate(
        ".calendar-check-mark",
        {
          pathLength: [0, 1],
          scale: [0.4, 1.25, 0.95, 1],
          opacity: [0, 1, 1, 1],
        },
        {
          duration: 0.7,
          ease: "easeOut",
          times: [0, 0.45, 0.75, 1],
        },
      );

      await Promise.all([frameAnim, checkAnim]);
    }, [animate, scope]);

    const stop = useCallback(() => {
      if (!scope.current) return;

      try {
       animate(
        ".calendar-check-frame",
        { y: 0, scale: 1 },
        { type: "spring", stiffness: 320, damping: 24 },
      );
      animate(
        ".calendar-check-mark",
        { pathLength: 1, scale: 1, opacity: 1 },
        { type: "spring", stiffness: 350, damping: 24 },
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

    const isSolid = filled === "dark" || filled === true;
    const activeCutout = cutoutColor ?? (isSolid ? "#FFFFFF" : color);

    return (
      <motion.svg
        ref={scope}
        xmlns="http://www.w3.org/2000/svg"
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke={sheetStroke}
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
        {/* Calendar Frame Group */}
        <motion.g
          className="calendar-check-frame"
          style={{
            transformBox: "view-box",
            originX: "12px", originY: "13px",
            willChange: "transform",
          }}
        >
          {/* Top Hanging Binder Rings */}
          <motion.path d="M8 2v4" />
          <motion.path d="M16 2v4" />

          {/* Calendar Body Box */}
          <motion.rect
            width="18"
            height="18"
            x="3"
            y="4"
            rx="2"
            fill={filled ? color : "none"}
            fillOpacity={isFullFill ? 1 : filled && !isSolid ? 0.22 : undefined}
          />

          {/* Header Divider Line */}
          <motion.path
            d="M3 10h18"
            stroke={isSolid ? activeCutout : sheetStroke}
            data-cutout={isSolid ? "stroke" : undefined}
          />
        </motion.g>

        {/* Appointment Confirmed Checkmark */}
        <motion.path
          className="calendar-check-mark"
          d="m9 16 2 2 4-4"
          stroke={isSolid ? activeCutout : checkColor}
          data-cutout={isSolid ? "stroke" : undefined}
          style={{
            transformBox: "view-box",
            originX: "12px", originY: "16px",
            willChange: "transform, opacity",
          }}
        />
        </g>
      </motion.svg>
    );
  },
);

CalendarCheckIcon.displayName = "CalendarCheckIcon";
export default CalendarCheckIcon;
