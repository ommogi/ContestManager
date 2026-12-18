"use client";

import { forwardRef, useImperativeHandle, useCallback, useEffect } from "react";
import type { AnimatedIconHandle, AnimatedIconProps } from "./types";
import { motion, useAnimate } from "motion/react";

export interface TicketIconProps extends AnimatedIconProps {}

export const TicketIcon = forwardRef<AnimatedIconHandle, TicketIconProps>(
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

      // 1. Ticket Card: anticipation dip -> crisp admission snap & tilt -> spring settle
      const cardAnim = animate(
        ".ticket-body",
        {
          y: [0, 1.2, -2.2, 0.4, 0],
          rotate: [0, -5, 4, -1.2, 0],
          scale: [1, 0.95, 1.06, 0.99, 1],
        },
        {
          duration: 0.88,
          ease: [0.22, 1, 0.36, 1],
          times: [0, 0.18, 0.52, 0.8, 1],
        },
      );

      // 2. Staggered Perforation Tear Wave (Top -> Middle -> Bottom along x=13)
      const perf1Anim = animate(
        ".ticket-perf-1",
        {
          scaleY: [1, 0.3, 1.45, 1],
          opacity: [1, 0.3, 1, 1],
        },
        { duration: 0.75, ease: "easeInOut" },
      );

      const perf2Anim = animate(
        ".ticket-perf-2",
        {
          scaleY: [1, 0.3, 1.45, 1],
          opacity: [1, 0.3, 1, 1],
        },
        { duration: 0.75, delay: 0.07, ease: "easeInOut" },
      );

      const perf3Anim = animate(
        ".ticket-perf-3",
        {
          scaleY: [1, 0.3, 1.45, 1],
          opacity: [1, 0.3, 1, 1],
        },
        { duration: 0.75, delay: 0.14, ease: "easeInOut" },
      );

      await Promise.all([cardAnim, perf1Anim, perf2Anim, perf3Anim]);
    }, [animate, scope]);

    const stop = useCallback(() => {
      if (!scope.current) return;

      try {
       animate(
        ".ticket-body",
        { rotate: 0, y: 0, scale: 1 },
        { type: "spring", stiffness: 380, damping: 24 },
      );
      animate(
        ".ticket-perf-1, .ticket-perf-2, .ticket-perf-3",
        { scaleY: 1, opacity: 1 },
        { type: "spring", stiffness: 360, damping: 22 },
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
      const id = setInterval(() => start(), 1900);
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
    const strokeCol = originalColor ? "#FF9500" : color;
    const cutoutColor = isSolid ? "var(--snapicon-cutout, var(--card, #FFFFFF))" : strokeCol;

    return (
      <motion.svg
        ref={scope}
        xmlns="http://www.w3.org/2000/svg"
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke={strokeCol}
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
        <motion.g
          className="ticket-body"
          style={{
            transformBox: "view-box",
            originX: "12px", originY: "12px",
            willChange: "transform",
          }}
        >
          {/* Main Notched Ticket Card */}
          <path
            d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z"
            fill={filled || originalColor ? strokeCol : "none"}
            fillOpacity={isFullFill ? 1 : originalColor ? 0.2 : filled ? (isSolid ? 1 : 0.22) : 0}
          />

          {/* Staggered Perforated Stub Divider Dashes (x=13) */}
          <motion.path
            className="ticket-perf-1" stroke={cutoutColor} data-cutout={isSolid ? "stroke" : undefined}
            d="M13 5v2"
            style={{
              transformBox: "view-box",
              originX: "13px", originY: "6px",
              willChange: "transform, opacity",
            }}
          />
          <motion.path
            className="ticket-perf-2" stroke={cutoutColor} data-cutout={isSolid ? "stroke" : undefined}
            d="M13 11v2"
            style={{
              transformBox: "view-box",
              originX: "13px", originY: "12px",
              willChange: "transform, opacity",
            }}
          />
          <motion.path
            className="ticket-perf-3" stroke={cutoutColor} data-cutout={isSolid ? "stroke" : undefined}
            d="M13 17v2"
            style={{
              transformBox: "view-box",
              originX: "13px", originY: "18px",
              willChange: "transform, opacity",
            }}
          />
        </motion.g>
        </g>
      </motion.svg>
    );
  },
);

TicketIcon.displayName = "TicketIcon";
export default TicketIcon;