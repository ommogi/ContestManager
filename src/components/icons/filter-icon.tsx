"use client";

import { forwardRef, useImperativeHandle, useCallback, useEffect } from "react";
import type { AnimatedIconHandle, AnimatedIconProps } from "./types";
import { motion, useAnimate } from "motion/react";

export interface FilterIconProps extends AnimatedIconProps {}

export const FilterIcon = forwardRef<AnimatedIconHandle, FilterIconProps>(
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
      // 1. Funnel Hopper Sieve Agitation: Rocking left-right to separate data
      const funnelAnim = animate(
        ".filter-funnel",
        {
          rotate: [0, -8, 8, -4, 2, 0],
          y: [0, 0.8, -0.6, 0.4, 0],
        },
        {
          duration: 0.82,
          ease: "easeInOut",
          times: [0, 0.2, 0.45, 0.7, 0.88, 1],
        },
      );

      // 2. Filtered Micro-Droplet 1 (Falling through bottom spout at t=0.25)
      const drop1Anim = animate(
        ".filter-drop-1",
        {
          y: [0, 3, 6],
          opacity: [0, 1, 0],
          scale: [0.6, 1.2, 0],
        },
        {
          duration: 0.52,
          delay: 0.22,
          ease: "easeIn",
        },
      );

      // 3. Filtered Micro-Droplet 2 (Staggered flow)
      const drop2Anim = animate(
        ".filter-drop-2",
        {
          y: [0, 4, 7],
          opacity: [0, 1, 0],
          scale: [0.5, 1.1, 0],
        },
        {
          duration: 0.52,
          delay: 0.38,
          ease: "easeIn",
        },
      );

      await Promise.all([funnelAnim, drop1Anim, drop2Anim]);
    }, [animate]);

    const stop = useCallback(() => {
      if (!scope.current) return;
      try {
       animate(
        ".filter-funnel",
        { rotate: 0, y: 0 },
        { type: "spring", stiffness: 360, damping: 24, mass: 0.5 },
      );
      animate(
        ".filter-drop-1, .filter-drop-2",
        { opacity: 0, scale: 0 },
        { duration: 0.15 },
      );
      } catch {}
    }, [animate]);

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
        {/* Filtered Droplet 1 (Falling below the spout at 12px, 19px) */}
        <motion.circle
          className="filter-drop-1"
          cx="12"
          cy="18"
          r="1.1"
          fill={color}
          stroke="none"
          initial={{ opacity: 0, scale: 0 }}
        />

        {/* Filtered Droplet 2 */}
        <motion.circle
          className="filter-drop-2"
          cx="12"
          cy="17.5"
          r="0.9"
          fill={color}
          stroke="none"
          initial={{ opacity: 0, scale: 0 }}
        />

        {/* Master Funnel Hopper Body (Pivoting at center 12px, 12px) */}
        <motion.g
          className="filter-funnel"
          style={{
            transformBox: "view-box",
            originX: "12px", originY: "12px",
            willChange: "transform",
          }}
        >
          {/* Classic Precision Funnel Outline */}
          <polygon
            points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"
            fill={filled ? color : "none"}
            fillOpacity={isFullFill ? 1 : filled ? 0.15 : 0}
          />
        </motion.g>
        </g>
      </motion.svg>
    );
  },
);

FilterIcon.displayName = "FilterIcon";
export default FilterIcon;
