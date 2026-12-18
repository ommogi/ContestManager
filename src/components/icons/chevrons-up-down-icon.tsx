"use client";

import { forwardRef, useImperativeHandle, useCallback, useEffect } from "react";
import type { AnimatedIconHandle, AnimatedIconProps } from "./types";
import { motion, useAnimate } from "motion/react";

export interface ChevronsUpDownIconProps extends AnimatedIconProps {}

export const ChevronsUpDownIcon = forwardRef<
  AnimatedIconHandle,
  ChevronsUpDownIconProps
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
      // 1. Top Chevron: anticipation pinch inward -> crisp spring expansion upward
      const topAnim = animate(
        ".chevron-top",
        {
          y: [0, 1.4, -2.8, 0.5, 0],
          scaleX: [1, 0.92, 1.08, 0.98, 1],
          scaleY: [1, 0.9, 1.12, 0.97, 1],
        },
        {
          duration: 0.75,
          ease: [0.22, 1, 0.36, 1],
          times: [0, 0.2, 0.54, 0.82, 1],
        },
      );

      // 2. Bottom Chevron: counter-pinch inward -> crisp spring expansion downward
      const botAnim = animate(
        ".chevron-bottom",
        {
          y: [0, -1.4, 2.8, -0.5, 0],
          scaleX: [1, 0.92, 1.08, 0.98, 1],
          scaleY: [1, 0.9, 1.12, 0.97, 1],
        },
        {
          duration: 0.75,
          ease: [0.22, 1, 0.36, 1],
          times: [0, 0.2, 0.54, 0.82, 1],
        },
      );

      await Promise.all([topAnim, botAnim]);
    }, [animate]);

    const stop = useCallback(() => {
      if (!scope.current) return;
      try {
       animate(
        ".chevron-top, .chevron-bottom",
        { y: 0, scaleX: 1, scaleY: 1 },
        { type: "spring", stiffness: 400, damping: 24 },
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
      const id = setInterval(() => start(), 1850);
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
        {/* Top Chevron (Closed triangle only when filled=true so stroke stays clean) */}
        <motion.path
          className="chevron-top"
          d={filled ? "M 7 9 L 12 4 L 17 9 Z" : "M 7 9 L 12 4 L 17 9"}
          fill={filled ? color : "none"}
          fillOpacity={isFullFill ? 1 : filled ? 0.22 : 0}
          stroke={color}
          strokeWidth={strokeWidth}
          style={{
            transformBox: "view-box",
            originX: "12px", originY: "6.5px",
            willChange: "transform",
          }}
        />

        {/* Bottom Chevron */}
        <motion.path
          className="chevron-bottom"
          d={filled ? "M 7 15 L 12 20 L 17 15 Z" : "M 7 15 L 12 20 L 17 15"}
          fill={filled ? color : "none"}
          fillOpacity={isFullFill ? 1 : filled ? 0.22 : 0}
          stroke={color}
          strokeWidth={strokeWidth}
          style={{
            transformBox: "view-box",
            originX: "12px", originY: "17.5px",
            willChange: "transform",
          }}
        />
        </g>
      </motion.svg>
    );
  },
);

ChevronsUpDownIcon.displayName = "ChevronsUpDownIcon";
export default ChevronsUpDownIcon;