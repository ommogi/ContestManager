"use client";

import { forwardRef, useImperativeHandle, useCallback, useEffect } from "react";
import type { AnimatedIconHandle, AnimatedIconProps } from "./types";
import { motion, useAnimate } from "motion/react";

export interface CalendarDaysIconProps extends AnimatedIconProps {}

export const CalendarDaysIcon = forwardRef<
  AnimatedIconHandle,
  CalendarDaysIconProps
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
    const dayDotColor = originalColor ? "#3B82F6" : color;

    const start = useCallback(async () => {
      if (!scope.current) return;

      // 1. Calendar frame does a subtle pendulum swing hanging from wall rings
      const frameAnim = animate(
        ".calendar-frame",
        {
          rotate: [0, -3.5, 3, -1.2, 0],
        },
        {
          duration: 0.85,
          ease: "easeInOut",
          times: [0, 0.25, 0.55, 0.8, 1],
        },
      );

      // 2. The 6 day schedule dots cascade in sequence row by row
      const dotsAnim = [1, 2, 3, 4, 5, 6].map((i) =>
        animate(
          `.cal-dot-${i}`,
          {
            scale: [1, 2.2, 0.85, 1],
            opacity: [0.6, 1, 0.85, 1],
          },
          {
            duration: 0.55,
            delay: (i - 1) * 0.07,
            ease: "easeInOut",
          },
        ),
      );

      await Promise.all([frameAnim, ...dotsAnim]);
    }, [animate, scope]);

    const stop = useCallback(() => {
      if (!scope.current) return;

      try {
       animate(
        ".calendar-frame",
        { rotate: 0 },
        { type: "spring", stiffness: 320, damping: 24 },
      );
      [1, 2, 3, 4, 5, 6].forEach((i) => {
        animate(
          `.cal-dot-${i}`,
          { scale: 1, opacity: 1 },
          { type: "spring", stiffness: 350, damping: 24 },
        );
      });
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
    const activeCutout = cutoutColor ?? (isSolid ? "var(--snapicon-cutout, var(--card, #FFFFFF))" : color);

    // Details are knocked out of a solid body and drawn in ink otherwise.


    const knockout =


      cutoutColor ?? (filled === "dark" || filled === true ? "var(--snapicon-cutout, var(--card, #FFFFFF))" : color);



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
        {/* Calendar Frame Group (Hanging from top 12px, 2px) */}
        <motion.g
          className="calendar-frame"
          style={{
            transformBox: "view-box",
            originX: "12px", originY: "2px",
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
            stroke={knockout}
            data-cutout={isSolid ? "stroke" : undefined}
          />

          {/* Row 1 Date Dots */}
          <motion.path
            className="cal-dot-1"
            d="M8 14h.01"
            stroke={knockout}
            data-cutout={isSolid ? "stroke" : undefined}
            style={{
              transformBox: "view-box",
              originX: "8px", originY: "14px",
              willChange: "transform, opacity",
            }}
          />
          <motion.path
            className="cal-dot-2"
            d="M12 14h.01"
            stroke={knockout}
            data-cutout={isSolid ? "stroke" : undefined}
            style={{
              transformBox: "view-box",
              originX: "12px", originY: "14px",
              willChange: "transform, opacity",
            }}
          />
          <motion.path
            className="cal-dot-3"
            d="M16 14h.01"
            stroke={knockout}
            data-cutout={isSolid ? "stroke" : undefined}
            style={{
              transformBox: "view-box",
              originX: "16px", originY: "14px",
              willChange: "transform, opacity",
            }}
          />

          {/* Row 2 Date Dots */}
          <motion.path
            className="cal-dot-4"
            d="M8 18h.01"
            stroke={knockout}
            data-cutout={isSolid ? "stroke" : undefined}
            style={{
              transformBox: "view-box",
              originX: "8px", originY: "18px",
              willChange: "transform, opacity",
            }}
          />
          <motion.path
            className="cal-dot-5"
            d="M12 18h.01"
            stroke={knockout}
            data-cutout={isSolid ? "stroke" : undefined}
            style={{
              transformBox: "view-box",
              originX: "12px", originY: "18px",
              willChange: "transform, opacity",
            }}
          />
          <motion.path
            className="cal-dot-6"
            d="M16 18h.01"
            stroke={knockout}
            data-cutout={isSolid ? "stroke" : undefined}
            style={{
              transformBox: "view-box",
              originX: "16px", originY: "18px",
              willChange: "transform, opacity",
            }}
          />
        </motion.g>
        </g>
      </motion.svg>
    );
  },
);

CalendarDaysIcon.displayName = "CalendarDaysIcon";
export default CalendarDaysIcon;
