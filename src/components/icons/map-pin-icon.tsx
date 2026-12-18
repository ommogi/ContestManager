"use client";

import { forwardRef, useImperativeHandle, useCallback, useEffect } from "react";
import type { AnimatedIconHandle, AnimatedIconProps } from "./types";
import { motion, useAnimate } from "motion/react";

export interface MapPinIconProps extends AnimatedIconProps {}

export const MapPinIcon = forwardRef<AnimatedIconHandle, MapPinIconProps>(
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
    const isSolidDark = (filled === "dark" || filled === true) && !originalColor;
    const isSolid = filled || originalColor;
    const activeCutout = cutoutColor ?? "var(--snapicon-cutout, var(--color-card, #FFFFFF))";
    const pinStroke = originalColor ? "#DC2626" : color;
    const pinFill = originalColor ? "#EF4444" : isSolid ? color : "none";
    const centerHole = originalColor ? "#FFFFFF" : isSolidDark ? activeCutout : color;
    const sonarStroke = originalColor ? "#F87171" : color;

    const start = useCallback(() => {
      if (!scope.current) return;
      // 1. First GPS Sonar ripple radiates outward from ground contact tip
      animate(
        ".mappin-sonar-1",
        {
          rx: [2, 7.5],
          ry: [0.8, 2.5],
          opacity: [0.9, 0],
        },
        { duration: 0.65, ease: "easeOut" },
      );

      // 2. Second wider GPS Sonar ripple cascades outward
      animate(
        ".mappin-sonar-2",
        {
          rx: [2, 10.5],
          ry: [0.8, 3.5],
          opacity: [0.75, 0],
        },
        { duration: 0.72, delay: 0.16, ease: "easeOut" },
      );

      // 3. Center target beacon illuminates with solid GPS coordinate lock
      animate(
        ".mappin-beacon-lock",
        {
          opacity: [0, 1, 0.35],
          scale: [0.5, 1, 0.85],
        },
        { duration: 0.45, ease: [0.16, 1, 0.3, 1] },
      );
    }, [animate]);

    const stop = useCallback(() => {
      if (!scope.current) return;
      try {
       animate(
        ".mappin-sonar-1, .mappin-sonar-2",
        { opacity: 0 },
        { duration: 0.2 },
      );
      animate(
        ".mappin-beacon-lock",
        { opacity: 0, scale: 0.5 },
        { duration: 0.2 },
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
        {/* Ground Radar Sonar Ripple Wave 2 (Expands outward on map surface) */}
        <motion.ellipse
          className="mappin-sonar-2"
          cx="12"
          cy="21.5"
          rx="2"
          ry="0.8"
          stroke={sonarStroke}
          strokeWidth={Math.max(1, strokeWidth - 0.75)}
          initial={{ opacity: 0 }}
          style={{ transformBox: "view-box", originX: "12px", originY: "21.5px" }}
        />

        {/* Ground Radar Sonar Ripple Wave 1 */}
        <motion.ellipse
          className="mappin-sonar-1"
          cx="12"
          cy="21.5"
          rx="2"
          ry="0.8"
          stroke={sonarStroke}
          strokeWidth={Math.max(1, strokeWidth - 0.5)}
          initial={{ opacity: 0 }}
          style={{ transformBox: "view-box", originX: "12px", originY: "21.5px" }}
        />

        {/* Ground Base Contact Point */}
        <ellipse cx="12" cy="21.5" rx="1.5" ry="0.6" fill={pinStroke} stroke="none" />

        {/* Rock-solid Location Pin Hull (Stationary, firmly planted on map) */}
        <path
          d="M 20 10 C 20 16 12 21.5 12 21.5 C 12 21.5 4 16 4 10 A 8 8 0 1 1 20 10 Z"
          fill={pinFill}
          fillOpacity={isFullFill ? 1 : originalColor ? 0.95 : filled === "light" ? 0.22 : 1}
          stroke={pinStroke}
          strokeWidth={strokeWidth}
        />

        {/* Outer Beacon Ring / Hole - In light mode, inner dot is dark */}
        <circle
          cx="12"
          cy="10"
          r="3"
          fill={centerHole}
          stroke={originalColor ? "#FFFFFF" : centerHole}
          strokeWidth={strokeWidth}
          data-cutout={isSolid && filled !== "light" ? "both" : undefined}
        />

        {/* Inner Solid Target Lock Dot (Illuminates when GPS coordinates acquire) */}
        <motion.circle
          className="mappin-beacon-lock"
          cx="12"
          cy="10"
          r="1.75"
          fill={isSolid ? color : centerHole}
          stroke="none"
          initial={{ opacity: 0, scale: 0.5 }}
          style={{ transformBox: "view-box", originX: "12px", originY: "10px" }}
        />
        </g>
      </motion.svg>
    );
  },
);

MapPinIcon.displayName = "MapPinIcon";
export default MapPinIcon;
