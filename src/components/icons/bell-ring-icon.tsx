"use client";

import { forwardRef, useImperativeHandle, useCallback, useEffect } from "react";
import type { AnimatedIconHandle, AnimatedIconProps } from "./types";
import { motion, useAnimate } from "motion/react";

export interface BellRingIconProps extends AnimatedIconProps {}

export const BellRingIcon = forwardRef<AnimatedIconHandle, BellRingIconProps>(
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
      // 1. Church bell canopy swings powerfully from top suspension hinge (12px, 2px)
      const bellAnim = animate(
        ".bell-ring-canopy",
        {
          rotate: [0, -18, 16, -11, 7, -2, 0],
        },
        {
          duration: 0.85,
          ease: "easeInOut",
        },
      );

      // 2. Interior clapper strikes sides in energetic counter-phase
      const clapperAnim = animate(
        ".bell-ring-clapper",
        {
          x: [0, 3, -3, 2, -1, 0],
        },
        {
          duration: 0.85,
          ease: "easeInOut",
        },
      );

      // 3. Left radiating acoustic wave expands outward
      const waveLeftAnim = animate(
        ".bell-ring-wave-left",
        {
          x: [0, -2.5, 0],
          scale: [0.8, 1.25, 1],
          opacity: [0.3, 1, 0.7, 1],
        },
        {
          duration: 0.6,
          delay: 0.05,
          ease: "easeOut",
        },
      );

      // 4. Right radiating acoustic wave expands outward
      const waveRightAnim = animate(
        ".bell-ring-wave-right",
        {
          x: [0, 2.5, 0],
          scale: [0.8, 1.25, 1],
          opacity: [0.3, 1, 0.7, 1],
        },
        {
          duration: 0.6,
          delay: 0.1,
          ease: "easeOut",
        },
      );

      await Promise.all([bellAnim, clapperAnim, waveLeftAnim, waveRightAnim]);
    }, [animate]);

    const stop = useCallback(() => {
      if (!scope.current) return;
      try {
       animate(".bell-ring-canopy", { rotate: 0 }, { duration: 0.25 });
      animate(".bell-ring-clapper", { x: 0 }, { duration: 0.2 });
      animate(".bell-ring-wave-left", { x: 0, scale: 1, opacity: 1 }, { duration: 0.2 });
      animate(".bell-ring-wave-right", { x: 0, scale: 1, opacity: 1 }, { duration: 0.2 });
      } catch {}
    }, [animate]);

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
    const bellStroke = originalColor ? "#D97706" : color;
    const bellFill = originalColor ? "#F59E0B" : (filled ? color : "none");
    const clapperColor = originalColor ? "#B45309" : color;
    const waveColor = originalColor ? "#FBBF24" : color;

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
        {/* Left Acoustic Ring Wave */}
        <motion.path
          className="bell-ring-wave-left"
          d="M4 2C2.8 3.7 2 5.7 2 8"
          style={{
            transformBox: "view-box",
            originX: "4px", originY: "5px",
            willChange: "transform, opacity",
          }}
        />

        {/* Right Acoustic Ring Wave */}
        <motion.path
          className="bell-ring-wave-right"
          d="M22 8c0-2.3-.8-4.3-2-6"
          style={{
            transformBox: "view-box",
            originX: "20px", originY: "5px",
            willChange: "transform, opacity",
          }}
        />

        {/* Pendulum Bell Clapper */}
        <motion.path
          className="bell-ring-clapper"
          d="M10.268 21a2 2 0 0 0 3.464 0"
          style={{
            transformBox: "view-box",
            originX: "12px", originY: "20px",
            willChange: "transform",
          }}
        />

        {/* Main Bell Canopy */}
        <motion.path
          className="bell-ring-canopy"
          d="M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326"
          fill={filled ? color : "none"}
          fillOpacity={isFullFill ? 1 : filled === "light" ? 0.22 : filled ? 1 : 0}
          style={{
            transformBox: "view-box",
            originX: "12px", originY: "2px",
            willChange: "transform",
          }}
        />
        </g>
      </motion.svg>
    );
  },
);

BellRingIcon.displayName = "BellRingIcon";
export default BellRingIcon;
