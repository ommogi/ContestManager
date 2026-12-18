"use client";

import {
  forwardRef,
  useId,
  useImperativeHandle,
  useCallback,
  useEffect,
} from "react";
import type { AnimatedIconHandle, AnimatedIconProps } from "./types";
import { motion, useAnimate } from "motion/react";

export interface CreditCardIconProps extends AnimatedIconProps {}

export const CreditCardIcon = forwardRef<AnimatedIconHandle, CreditCardIconProps>(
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
    const rawId = useId().replace(/:/g, "");
    const clipId = `cc-clip-${rawId}`;

    const isSolidDark = filled === "dark" || filled === true;
    const isSolid = isSolidDark || originalColor;
    const isFilled = Boolean(filled || originalColor);
    const ink = originalColor ? "#60A5FA" : color;

    const start = useCallback(async () => {
      if (!scope.current) return;

      // Reset hologram swipe beam before firing
      await animate(".cc-swipe-glint", { x: -22, opacity: 0 }, { duration: 0 });

      // 1. Master Card Chassis: Confident contactless terminal tap & rebound
      const cardAnim = animate(
        ".cc-rig",
        {
          y: [0, -1.8, 0.5, -0.2, 0],
          rotate: [0, -6, 3.5, -1, 0],
          scaleX: [1, 0.96, 1.03, 0.99, 1],
          scaleY: [1, 1.04, 0.97, 1.01, 1],
        },
        {
          duration: 0.86,
          ease: "easeInOut",
          times: [0, 0.28, 0.62, 0.84, 1],
        },
      );

      // 2. Holographic Terminal Read Sweep (Clipped strictly inside card body)
      const glintAnim = animate(
        ".cc-swipe-glint",
        {
          x: [-22, 24],
          opacity: [0, 0.65, 0],
        },
        {
          duration: 0.68,
          delay: 0.08,
          ease: "easeInOut",
          times: [0, 0.5, 1],
        },
      );

      // 3. EMV Smart Chip: Contactless authentication pulse
      const chipAnim = animate(
        ".cc-chip",
        {
          scale: [1, 1.24, 0.92, 1.08, 1],
        },
        {
          duration: 0.72,
          delay: 0.12,
          ease: "easeInOut",
          times: [0, 0.32, 0.64, 0.86, 1],
        },
      );

      // 4. Card Number Group: Crisp verification draw-in
      const numAnim = animate(
        ".cc-num",
        {
          x: [0, 1.2, -0.3, 0],
          opacity: [1, 0.4, 1, 1],
        },
        {
          duration: 0.72,
          delay: 0.16,
          ease: "easeInOut",
          times: [0, 0.35, 0.75, 1],
        },
      );

      await Promise.all([cardAnim, glintAnim, chipAnim, numAnim]);
    }, [animate, scope]);

    const stop = useCallback(() => {
      if (!scope.current) return;

      try {
       animate(
        ".cc-rig",
        { y: 0, rotate: 0, scaleX: 1, scaleY: 1 },
        { type: "spring", stiffness: 360, damping: 24, mass: 0.5 },
      );
      animate(
        ".cc-chip",
        { scale: 1 },
        { type: "spring", stiffness: 380, damping: 22, mass: 0.5 },
      );
      animate(
        ".cc-num",
        { x: 0, opacity: 1 },
        { type: "spring", stiffness: 380, damping: 22, mass: 0.5 },
      );
      animate(
        ".cc-swipe-glint",
        { x: -22, opacity: 0 },
        { duration: 0.15 },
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
        stroke={ink}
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
        <defs>
          <clipPath id={clipId}>
            <rect x="2" y="5" width="20" height="14" rx="2.5" />
          </clipPath>
        </defs>

        <motion.g
          className="cc-rig"
          style={{
            transformBox: "view-box",
            originX: "12px", originY: "12px",
            willChange: "transform",
          }}
        >
          {/* Clipped Holographic Terminal Read Shimmer */}
          <g clipPath={`url(#${clipId})`}>
            <motion.path
              className="cc-swipe-glint"
              d="M 8 3 L 13 3 L 8 21 L 3 21 Z"
              fill={ink}
              stroke="none"
              initial={{ x: -22, opacity: 0 }}
              style={{ willChange: "transform, opacity" }}
            />
          </g>

          {/* Outer Bank Card Frame */}
          <rect
            x="2"
            y="5"
            width="20"
            height="14"
            rx="2.5"
            fill={isFilled ? ink : "none"} fillOpacity={isFullFill ? 1 : filled === "light" ? 0.22 : 1}
            stroke={isSolidDark ? "none" : ink}
            strokeWidth={isSolidDark ? 0 : strokeWidth}
          />

          {/* Magnetic Reader Stripe Seam */}
          <line
            x1="2"
            y1="9.5"
            x2="22"
            y2="9.5"
            data-cutout={isSolidDark ? "stroke" : undefined}
            stroke={isSolidDark ? "var(--snapicon-cutout, var(--card, #FFFFFF))" : ink}
            strokeWidth={strokeWidth}
          />

          {/* EMV Contactless Smart Chip */}
          <motion.line
            className="cc-chip"
            data-cutout={isSolidDark ? "stroke" : undefined}
            x1="6"
            y1="14.5"
            x2="8"
            y2="14.5"
            stroke={isSolidDark ? "var(--snapicon-cutout, var(--card, #FFFFFF))" : ink}
            strokeWidth={strokeWidth * 1.15}
            style={{
              transformBox: "view-box",
              originX: "7px", originY: "14.5px",
              willChange: "transform",
            }}
          />

          {/* Embossed Account Number Segment */}
          <motion.line
            className="cc-num"
            data-cutout={isSolidDark ? "stroke" : undefined}
            x1="11.5"
            y1="14.5"
            x2="16.5"
            y2="14.5"
            stroke={isSolidDark ? "var(--snapicon-cutout, var(--card, #FFFFFF))" : ink}
            strokeWidth={strokeWidth}
            style={{
              transformBox: "view-box",
              originX: "14px", originY: "14.5px",
              willChange: "transform, opacity",
            }}
          />
        </motion.g>
        </g>
      </motion.svg>
    );
  },
);

CreditCardIcon.displayName = "CreditCardIcon";
export default CreditCardIcon;