"use client";

import { forwardRef, useImperativeHandle, useCallback, useEffect } from "react";
import type { AnimatedIconHandle, AnimatedIconProps } from "./types";
import { motion, useAnimate } from "motion/react";

export interface UndoIconProps extends AnimatedIconProps {}

export const UndoIcon = forwardRef<AnimatedIconHandle, UndoIconProps>(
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
      // 1. Arc coils backward with elastic recovery snap
      const arcAnim = animate(
        ".undo-arc",
        {
          rotate: [0, 10, -16, 2, 0],
          x: [0, 1.5, -3, 0.5, 0],
        },
        {
          duration: 0.72,
          ease: "easeInOut",
        },
      );

      // 2. Arrowhead flexes and pops during rewind surge
      const headAnim = animate(
        ".undo-head",
        {
          scale: [1, 0.9, 1.25, 1],
          x: [0, 1, -2, 0],
        },
        {
          duration: 0.65,
          ease: "easeOut",
        },
      );

      await Promise.all([arcAnim, headAnim]);
    }, [animate]);

    const stop = useCallback(() => {
      if (!scope.current) return;
      try {
       animate(".undo-arc", { rotate: 0, x: 0 }, { duration: 0.25 });
      animate(".undo-head", { scale: 1, x: 0 }, { duration: 0.2 });
      } catch {}
    }, [animate]);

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
        {/* Main Undo Arc Body */}
        <motion.path
          className="undo-arc"
          d="M 21 17 A 9 9 0 0 0 12 8 A 9 9 0 0 0 6 10.3 L 3 13"
          stroke={color}
          strokeWidth={strokeWidth}
          style={{
            transformBox: "view-box",
            originX: "12px", originY: "14px",
            willChange: "transform",
          }}
        />

        {/* Undo Arrowhead */}
        <motion.polyline
          className="undo-head"
          points="3 7 3 13 9 13"
          fill={filled ? color : "none"} fillOpacity={isFullFill ? 1 : filled === "light" ? 0.22 : 1}
          stroke={color}
          strokeWidth={strokeWidth}
          style={{
            transformBox: "view-box",
            originX: "3px", originY: "13px",
            willChange: "transform",
          }}
        />
        </g>
      </motion.svg>
    );
  },
);

UndoIcon.displayName = "UndoIcon";
export default UndoIcon;
