"use client";

import { forwardRef, useImperativeHandle, useCallback, useEffect } from "react";
import type { AnimatedIconHandle, AnimatedIconProps } from "./types";
import { motion, useAnimate } from "motion/react";

export interface ArrowTrendUpIconProps extends AnimatedIconProps {}

export const ArrowTrendUpIcon = forwardRef<
  AnimatedIconHandle,
  ArrowTrendUpIconProps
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
    const [scope, animate] = useAnimate();

    const start = useCallback(async () => {
      if (!scope.current) return;

      const lineAnim = animate(
        ".trd-line",
        { pathLength: [0, 1] },
        { duration: 0.58, ease: [0.22, 1, 0.36, 1] },
      );
      const headAnim = animate(
        ".trd-head",
        { x: [-1, 1.2, 0], y: [1, -1.2, 0] },
        { duration: 0.5, delay: 0.32, ease: "easeOut" },
      );

      await Promise.all([lineAnim, headAnim]);
    }, [animate, scope]);

    const stop = useCallback(() => {
      if (!scope.current) return;
      try {
       animate(".trd-line", { pathLength: 1 }, { duration: 0.2 });
      animate(
        ".trd-head",
        { x: 0, y: 0 },
        { type: "spring", stiffness: 360, damping: 24, mass: 0.5 },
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
      if (trigger === "click") start();
      onClick?.(e);
    };

    const isSolidDark = (filled === "dark" || filled === true) && !originalColor;
    const strokeCol = originalColor ? "#10B981" : color;

    return (
      <motion.svg
        ref={scope}
        xmlns="http://www.w3.org/2000/svg"
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke={color}
        strokeWidth={isSolidDark ? strokeWidth * 1.15 : strokeWidth}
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
        <motion.polyline
          className="trd-line"
          points="3 17 9 11 13 15 20.5 7.5"
          stroke={strokeCol}
          fill="none"
        />
        <motion.polyline
          className="trd-head"
          points="15 7.2 20.8 7.2 20.8 13"
          stroke={strokeCol}
          fill="none"
          style={{ willChange: "transform" }}
        />
        </g>
      </motion.svg>
    );
  },
);

ArrowTrendUpIcon.displayName = "ArrowTrendUpIcon";
export default ArrowTrendUpIcon;
