"use client";

import { forwardRef, useImperativeHandle, useCallback, useEffect } from "react";
import type { AnimatedIconHandle, AnimatedIconProps } from "./types";
import { motion, useAnimate } from "motion/react";

export interface SendIconProps extends AnimatedIconProps {}

export const SendIcon = forwardRef<AnimatedIconHandle, SendIconProps>(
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
    const planeStroke = originalColor ? "#0284C7" : color;
    const planeFill = originalColor ? "#38BDF8" : (filled ? color : "none");
    const isSolid = filled || originalColor;
    const creaseColor = isSolid ? "var(--snapicon-cutout, var(--color-card, #FFFFFF))" : color;

    const start = useCallback(async () => {
      if (!scope.current) return;
      // 1. Subtle micro-anticipation: Halka sa pull-back aur nose tilt
      await animate(
        ".send-plane",
        {
          x: -1.75,
          y: 0.35,
          rotate: -3.5,
          scale: 0.97,
        },
        {
          duration: 0.16,
          ease: [0.33, 1, 0.68, 1],
        },
      );

      // 2. Center crease subtle draw-in & settle (secondary micro-detail)
      animate(
        ".send-crease",
        {
          pathLength: [1, 0.72, 1],
          opacity: [1, 0.65, 1],
        },
        {
          duration: 0.5,
          ease: [0.22, 1, 0.36, 1],
        },
      );

      // 3. Whisper-soft air trails (sirf halki si hawa ki feel ke liye)
      animate(
        ".send-trail-1",
        {
          pathLength: [0, 0.85, 0],
          opacity: [0, 0.45, 0],
          x: [1.5, -2.5],
        },
        {
          duration: 0.42,
          ease: "easeOut",
        },
      );

      animate(
        ".send-trail-2",
        {
          pathLength: [0, 0.75, 0],
          opacity: [0, 0.35, 0],
          x: [2, -3],
        },
        {
          duration: 0.45,
          delay: 0.04,
          ease: "easeOut",
        },
      );

      // 4. Silky forward glide & damped settle back home
      animate(
        ".send-plane",
        {
          x: [-1.75, 3.25, -0.4, 0],
          y: [0.35, -0.5, 0.1, 0],
          rotate: [-3.5, 1.5, -0.5, 0],
          scale: [0.97, 1.02, 0.995, 1],
        },
        {
          duration: 0.58,
          times: [0, 0.42, 0.78, 1],
          ease: [0.16, 1, 0.3, 1], // Custom Apple/Linear-style spring curve
        },
      );
    }, [animate]);

    const stop = useCallback(() => {
      if (!scope.current) return;
      try {
       animate(
        ".send-plane",
        { x: 0, y: 0, rotate: 0, scale: 1 },
        { duration: 0.25, ease: [0.22, 1, 0.36, 1] },
      );
      animate(
        ".send-crease",
        { pathLength: 1, opacity: 1 },
        { duration: 0.2, ease: "easeOut" },
      );
      animate(
        ".send-trail-1, .send-trail-2",
        { opacity: 0, pathLength: 0, x: 0 },
        { duration: 0.15, ease: "easeOut" },
      );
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

    const trailStroke = Math.max(1, strokeWidth * 0.75);

    return (
      <motion.svg
        ref={scope}
        xmlns="http://www.w3.org/2000/svg"
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke={planeStroke}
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
        {/* Minimal Air Trails */}
        <motion.line
          className="send-trail-1"
          x1="1.5"
          y1="9.5"
          x2="4.2"
          y2="9.5"
          strokeWidth={trailStroke}
          initial={{ pathLength: 0, opacity: 0 }}
        />
        <motion.line
          className="send-trail-2"
          x1="1"
          y1="14.5"
          x2="3.8"
          y2="14.5"
          strokeWidth={trailStroke}
          initial={{ pathLength: 0, opacity: 0 }}
        />

        {/* Paper Plane Fuselage */}
        <motion.g
          className="send-plane" stroke={planeStroke} fill={planeFill} fillOpacity={isFullFill ? 1 : originalColor ? 0.35 : undefined}
          style={{ transformBox: "view-box", originX: "10px", originY: "12px" }}
        >
          {/* Main Paper Plane Wings */}
          <path
            d="M3.714 3.048a.498.498 0 0 0-.683.627l2.843 7.627a2 2 0 0 1 0 1.396l-2.842 7.627a.498.498 0 0 0 .682.627l18-8.5a.5.5 0 0 0 0-.904z"
            fill={isSolid ? color : "none"}
            fillOpacity={isFullFill ? 1 : filled === "light" ? 0.22 : 1}
            stroke={color}
            strokeWidth={strokeWidth}
          />
          {/* Center Fold Crease (Transparent in light mode) */}
          <motion.path
            className="send-crease"
            d="M6 12h16"
            stroke={filled === "light" ? "transparent" : creaseColor}
            strokeWidth={strokeWidth}
            initial={{ pathLength: 1, opacity: 1 }}
          />
        </motion.g>
        </g>
      </motion.svg>
    );
  },
);

SendIcon.displayName = "SendIcon";
export default SendIcon;