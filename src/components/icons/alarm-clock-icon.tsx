"use client";

import { forwardRef, useImperativeHandle, useCallback, useEffect } from "react";
import type { AnimatedIconHandle, AnimatedIconProps } from "./types";
import { motion, useAnimate } from "motion/react";

export interface AlarmClockIconProps extends AnimatedIconProps {}

export const AlarmClockIcon = forwardRef<
  AnimatedIconHandle,
  AlarmClockIconProps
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
    const bellColor = originalColor ? "#F59E0B" : color;
    const dialStroke = originalColor ? "#DC2626" : color;
    const dialFill = originalColor ? "#EF4444" : (filled ? color : "none");
    const footColor = originalColor ? "#94A3B8" : color;
    const handColor = originalColor ? "#1E293B" : color;

    const start = useCallback(async () => {
      if (!scope.current) return;

      // 1. Alarm clock body and ringing bells shake rapidly side-to-side
      const ringAnim = animate(
        ".alarm-body",
        {
          rotate: [0, -8, 8, -7, 7, -4, 4, -1, 0],
          y: [0, -1.5, 0.5, -1, 0.5, 0],
        },
        {
          duration: 0.8,
          ease: "easeInOut",
          times: [0, 0.15, 0.3, 0.45, 0.6, 0.75, 0.88, 0.95, 1],
        },
      );

      // 2. Clock hands tick and spin through time
      const handsAnim = animate(
        ".alarm-hands",
        {
          rotate: [0, 360],
        },
        {
          duration: 0.8,
          ease: "easeInOut",
        },
      );

      await Promise.all([ringAnim, handsAnim]);
    }, [animate, scope]);

    const stop = useCallback(() => {
      if (!scope.current) return;

      try {
       animate(
        ".alarm-body",
        { rotate: 0, y: 0 },
        { type: "spring", stiffness: 350, damping: 25 },
      );
      animate(
        ".alarm-hands",
        { rotate: 0 },
        { type: "spring", stiffness: 320, damping: 24 },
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

    const isSolid = filled === "dark" || filled === true;
    const activeCutout = cutoutColor ?? (isSolid ? "var(--snapicon-cutout, #FFFFFF)" : color);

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
        {/* Ringing Clock Body (Bells, Feet, Dial) */}
        <motion.g
          className="alarm-body"
          style={{
            transformBox: "view-box",
            originX: "12px", originY: "13px",
            willChange: "transform",
          }}
        >
          {/* Main Dial */}
          <motion.circle
            cx="12"
            cy="13"
            r="8"
            fill={filled ? color : "none"}
            fillOpacity={isFullFill ? 1 : isSolid ? 1 : 0.22}
          />

          {/* Top Left Bell */}
          <motion.path d="M5 3 2 6" />

          {/* Top Right Bell */}
          <motion.path d="m22 6-3-3" />

          {/* Bottom Left Foot */}
          <motion.path d="M6.38 18.7 4 21" />

          {/* Bottom Right Foot */}
          <motion.path d="M17.64 18.67 20 21" />

          {/* Internal Clock Hands (Pivoting at center 12px, 13px) */}
          <motion.path
            className="alarm-hands"
            d="M12 9v4l2 2"
            stroke={isSolid ? activeCutout : handColor}
            data-cutout={isSolid ? "stroke" : undefined}
            style={{
              transformBox: "view-box",
              originX: "12px", originY: "13px",
              willChange: "transform",
            }}
          />
        </motion.g>
        </g>
      </motion.svg>
    );
  },
);

AlarmClockIcon.displayName = "AlarmClockIcon";
export default AlarmClockIcon;
