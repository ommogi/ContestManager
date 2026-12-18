"use client";

import {
  forwardRef,
  useImperativeHandle,
  useCallback,
  useEffect,
  useId,
} from "react";
import type { AnimatedIconHandle, AnimatedIconProps } from "./types";
import { motion, useAnimate } from "motion/react";

export interface MoonIconProps extends AnimatedIconProps {}

export const MoonIcon = forwardRef<AnimatedIconHandle, MoonIconProps>(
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
    const uid = useId().replace(/:/g, "");
    const moonGradId = `moon-grad-${uid}`;

    const start = useCallback(async () => {
      if (!scope.current) return;

      // 1. Crescent Moon Celestial Cradle Swing & Float
      const moonAnim = animate(
        ".moon-crescent",
        {
          rotate: [0, -18, 12, -4, 0],
          y: [0, -1.8, 0.4, 0],
          scale: [1, 1.06, 0.98, 1],
        },
        {
          duration: 0.9,
          ease: [0.22, 1, 0.36, 1],
          times: [0, 0.26, 0.62, 0.85, 1],
        },
      );

      // 2. Night Sky Star Twinkle
      const starAnim = animate(
        ".moon-star",
        {
          scale: [0, 1.35, 0.8, 1.15, 0],
          opacity: [0, 1, 0.5, 1, 0],
          rotate: [0, 45, 90],
        },
        {
          duration: 0.85,
          delay: 0.08,
          ease: "easeOut",
        },
      );

      await Promise.all([moonAnim, starAnim]);
    }, [animate, scope]);

    const stop = useCallback(() => {
      if (!scope.current) return;
      try {
       animate(
        ".moon-crescent",
        { rotate: 0, y: 0, scale: 1 },
        { type: "spring", stiffness: 320, damping: 22 },
      );
      animate(
        ".moon-star",
        { scale: 0, opacity: 0, rotate: 0 },
        { duration: 0.2 },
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
      const id = setInterval(() => start(), 2200);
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

    const isSolidDark = (filled === "dark" || filled === true) && !originalColor;
    const isLight = filled === "light" && !originalColor;
    void cutoutColor;

    const strokeCol = originalColor ? "#64748B" : color;
    const fillCol = originalColor
      ? `url(#${moonGradId})`
      : filled
        ? color
        : "none";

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
        {originalColor && (
          <defs>
            <linearGradient
              id={moonGradId}
              x1="4"
              y1="3"
              x2="20"
              y2="21"
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0%" stopColor="#F8FAFC" />
              <stop offset="100%" stopColor="#CBD5E1" />
            </linearGradient>
          </defs>
        )}

        {/* Twinkling Night Star Accent (Top-Right) */}
        <motion.path
          className="moon-star"
          d="M19 3.5L19.5 5L21 5.5L19.5 6L19 7.5L18.5 6L17 5.5L18.5 5Z"
          fill={originalColor ? "#FACC15" : strokeCol}
          stroke="none"
          initial={{ scale: 0, opacity: 0 }}
          style={{
            transformBox: "view-box",
            originX: 19 / 24,
            originY: 5.5 / 24,
            willChange: "transform, opacity",
          }}
        />

        {/* Crescent Moon Body */}
        <motion.path
          className="moon-crescent"
          d="M 12 3 A 6 6 0 0 0 21 12 A 9 9 0 1 1 12 3 Z"
          fill={fillCol}
          fillOpacity={isFullFill ? 1 : originalColor ? 1 : isSolidDark ? 1 : isLight ? 0.24 : 0}
          stroke={isSolidDark ? "none" : strokeCol}
          strokeWidth={isSolidDark ? 0 : strokeWidth}
          style={{
            transformBox: "view-box",
            originX: 0.5,
            originY: 0.5,
            willChange: "transform",
          }}
        />
        </g>
      </motion.svg>
    );
  },
);

MoonIcon.displayName = "MoonIcon";
export default MoonIcon;
