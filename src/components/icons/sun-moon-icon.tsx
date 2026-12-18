"use client";

import { forwardRef, useImperativeHandle, useCallback, useEffect } from "react";
import type { AnimatedIconHandle, AnimatedIconProps } from "./types";
import { motion, useAnimate } from "motion/react";

export interface SunMoonIconProps extends AnimatedIconProps {}

export const SunMoonIcon = forwardRef<AnimatedIconHandle, SunMoonIconProps>(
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
    const sunStroke = originalColor ? "#D97706" : color;
    const sunFill = originalColor ? "#F59E0B" : (filled ? color : "none");
    const moonStroke = originalColor ? "#1E40AF" : color;
    const moonFill = originalColor ? "#2563EB" : (filled ? color : "none");
    const rayColor = originalColor ? "#FBBF24" : color;
    const isFilledActive = Boolean(filled || originalColor);

    const start = useCallback(async () => {
      if (!scope.current) return;
      // Sun rays rotate and pulse
      animate(
        ".sun-rays",
        {
          rotate: [0, 45, 90],
          scale: [1, 1.12, 1],
        },
        {
          duration: 0.6,
          ease: "easeInOut",
        },
      );

      animate(
        ".sun-core",
        {
          scale: [1, 0.85, 1],
        },
        {
          duration: 0.4,
          ease: "easeInOut",
        },
      );
    }, [animate]);

    const stop = useCallback(async () => {
      if (!scope.current) return;
      try {
       animate(".sun-rays", { rotate: 0, scale: 1 }, { duration: 0.25, ease: "easeOut" });
      animate(".sun-core", { scale: 1 }, { duration: 0.2, ease: "easeOut" });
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
        className={`inline-block select-none cursor-pointer transition-colors ${className}`}
        onHoverStart={trigger === "hover" ? start : undefined}
        onHoverEnd={trigger === "hover" ? stop : undefined}
        onClick={handleClick}
        style={{ transformOrigin: "12px 12px" }}
        {...props}
      >
        <g opacity={isLightTone ? 0.28 : undefined}>
        <motion.circle
          className="sun-core"
          cx="12"
          cy="12"
          r="4"
          fill={isFilledActive ? color : "none"} fillOpacity={isFullFill ? 1 : filled === "light" ? 0.22 : 1}
          style={{ transformBox: "view-box", originX: "12px", originY: "12px" }}
        />
        <motion.g className="sun-rays" style={{ transformBox: "view-box", originX: "12px", originY: "12px" }}>
          <path d="M12 2v2" />
          <path d="M12 20v2" />
          <path d="m4.93 4.93 1.41 1.41" />
          <path d="m17.66 17.66 1.41 1.41" />
          <path d="M2 12h2" />
          <path d="M20 12h2" />
          <path d="m6.34 17.66-1.41 1.41" />
          <path d="m19.07 4.93-1.41 1.41" />
        </motion.g>
        </g>
      </motion.svg>
    );
  },
);

SunMoonIcon.displayName = "SunMoonIcon";
export default SunMoonIcon;
