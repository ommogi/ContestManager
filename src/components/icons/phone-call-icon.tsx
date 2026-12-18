"use client";

import { forwardRef, useImperativeHandle, useCallback, useEffect } from "react";
import type { AnimatedIconHandle, AnimatedIconProps } from "./types";
import { motion, useAnimate } from "motion/react";

export interface PhoneCallIconProps extends AnimatedIconProps {}

export const PhoneCallIcon = forwardRef<AnimatedIconHandle, PhoneCallIconProps>(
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
    const handsetStroke = originalColor ? "#059669" : color;
    const handsetFill = originalColor ? "#10B981" : (filled ? color : "none");
    const waveColor = originalColor ? "#34D399" : color;

    const start = useCallback(async () => {
      if (!scope.current) return;
      // 1. Handset: Diminishing rotational acoustic bell wobble (Physics Rule 4 Archetype 4)
      const handsetAnim = animate(
        ".phone-handset",
        {
          rotate: [0, -14, 16, -11, 8, -4, 2, 0],
          scale: [1, 1.06, 0.96, 1.04, 0.98, 1.01, 1, 1],
        },
        {
          duration: 0.88,
          ease: "easeInOut",
          times: [0, 0.14, 0.3, 0.46, 0.62, 0.76, 0.88, 1],
        },
      );

      // 2. Inner Acoustic Soundwave Arc
      const wave1Anim = animate(
        ".phone-wave-inner",
        {
          scale: [0.8, 1.15, 1.4],
          opacity: [0, 1, 0],
          x: [0, 1.2, 2.8],
          y: [0, -1.2, -2.8],
        },
        {
          duration: 0.6,
          delay: 0.08,
          ease: "easeInOut",
          times: [0, 0.45, 1],
        },
      );

      // 3. Outer Acoustic Soundwave Arc
      const wave2Anim = animate(
        ".phone-wave-outer",
        {
          scale: [0.8, 1.2, 1.5],
          opacity: [0, 1, 0],
          x: [0, 1.5, 3.5],
          y: [0, -1.5, -3.5],
        },
        {
          duration: 0.64,
          delay: 0.18,
          ease: "easeInOut",
          times: [0, 0.45, 1],
        },
      );

      await Promise.all([handsetAnim, wave1Anim, wave2Anim]);
    }, [animate]);

    const stop = useCallback(() => {
      if (!scope.current) return;
      try {
       animate(
        ".phone-handset",
        { rotate: 0, scale: 1 },
        { type: "spring", stiffness: 380, damping: 24, mass: 0.5 },
      );
      animate(
        ".phone-wave-inner, .phone-wave-outer",
        { opacity: 0, scale: 1, x: 0, y: 0 },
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
        {/* Inner Voice Radiation Arc */}
        <motion.path
          className="phone-wave-inner"
          d="M 14 3.5 A 5 5 0 0 1 20.5 10"
          stroke={waveColor}
          strokeWidth={strokeWidth * 0.9}
          initial={{ opacity: 0 }}
          style={{
            transformBox: "view-box",
            originX: "14px", originY: "10px",
            willChange: "transform, opacity",
          }}
        />

        {/* Outer Voice Radiation Arc */}
        <motion.path
          className="phone-wave-outer"
          d="M 14 1 A 8 8 0 0 1 23 10"
          stroke={color}
          strokeWidth={strokeWidth * 0.9}
          initial={{ opacity: 0 }}
          style={{
            transformBox: "view-box",
            originX: "14px", originY: "10px",
            willChange: "transform, opacity",
          }}
        />

        {/* Master Telephone Handset Group */}
        <motion.path
          className="phone-handset"
          d="M 22 16.92 V 19.92 A 2 2 0 0 1 19.82 21.92 A 19.88 19.88 0 0 1 11.23 18.84 A 19.5 19.5 0 0 1 5.08 12.69 A 19.86 19.86 0 0 1 2 4.1 A 2 2 0 0 1 3.99 2.1 H 6.99 A 2 2 0 0 1 8.99 3.82 C 9.15 5.04 9.45 6.22 9.87 7.34 A 2 2 0 0 1 9.42 9.45 L 8.15 10.72 C 9.55 13.18 11.58 15.21 14.04 16.61 L 15.31 15.34 A 2 2 0 0 1 17.42 14.89 C 18.54 15.31 19.72 15.61 20.94 15.77 A 2 2 0 0 1 22 16.92 Z"
          fill={filled ? color : "none"} fillOpacity={isFullFill ? 1 : filled === "light" ? 0.22 : 1}
          stroke={color}
          strokeWidth={strokeWidth}
          style={{
            transformBox: "view-box",
            originX: "12px", originY: "12px",
            willChange: "transform",
          }}
        />
        </g>
      </motion.svg>
    );
  },
);

PhoneCallIcon.displayName = "PhoneCallIcon";
export default PhoneCallIcon;
