"use client";

import { forwardRef, useImperativeHandle, useCallback, useEffect } from "react";
import type { AnimatedIconHandle, AnimatedIconProps } from "./types";
import { motion, useAnimate } from "motion/react";

export interface WalletIconProps extends AnimatedIconProps {}

export const WalletIcon = forwardRef<AnimatedIconHandle, WalletIconProps>(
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
    const walletStroke = originalColor ? "#78350F" : color;
    const walletFill = originalColor ? "#92400E" : (filled ? color : "none");
    const cardColor = originalColor ? "#0284C7" : color;
    const claspColor = originalColor ? "#F59E0B" : color;

    const start = useCallback(async () => {
      if (!scope.current) return;
      // 1. Wallet leather body expands
      const walletAnim = animate(
        ".wallet-housing",
        {
          scale: [1, 1.03, 0.98, 1],
        },
        {
          duration: 0.7,
          ease: "easeInOut",
        },
      );

      // 2. Clasp tab springs open and snaps back with mechanical snap
      const claspAnim = animate(
        ".wallet-clasp",
        {
          x: [0, 2.5, -0.5, 0],
          scale: [1, 1.15, 0.95, 1],
        },
        {
          duration: 0.65,
          ease: "easeInOut",
        },
      );

      await Promise.all([walletAnim, claspAnim]);
    }, [animate]);

    const stop = useCallback(() => {
      if (!scope.current) return;
      try {
       animate(".wallet-housing", { scale: 1 }, { duration: 0.25 });
      animate(".wallet-clasp", { x: 0, scale: 1 }, { duration: 0.2 });
      } catch {}
    }, [animate]);

    useImperativeHandle(ref, () => ({
      startAnimation: start,
      stopAnimation: stop,
    }));

    useEffect(() => {
      if (trigger !== "loop") return;
      start();
      const id = setInterval(() => start(), 2000);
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

    const isSolid = filled === "dark" || filled === true;
    const activeCutout = cutoutColor ?? (isSolid ? "var(--snapicon-cutout, var(--card, #FFFFFF))" : color);

    // Details are knocked out of a solid body and drawn in ink otherwise.


    const knockout =


      cutoutColor ?? (filled === "dark" || filled === true ? "var(--snapicon-cutout, var(--card, #FFFFFF))" : color);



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
        {/* Main Leather Fold Wallet Housing */}
        <motion.g
          className="wallet-housing" stroke={walletStroke} fill={walletFill} fillOpacity={isFullFill ? 1 : originalColor ? 0.25 : undefined}
          style={{
            transformBox: "view-box",
            originX: "12px", originY: "14px",
            willChange: "transform",
          }}
        >
          {/* Main Wallet Leather Body - Closed rectangle */}
          <rect
            x="3"
            y="5"
            width="18"
            height="16"
            rx="2.5"
            fill={filled ? color : "none"}
            fillOpacity={isFullFill ? 1 : filled ? (isSolid ? 1 : 0.22) : 0}
            stroke={isSolid ? "none" : color}
            strokeWidth={isSolid ? 0 : strokeWidth}
          />

          {/* Top Money Slot Header Fold */}
          <path
            d="M 5 5 V 3 A 1 1 0 0 1 6 2 H 18 A 1 1 0 0 1 19 3 V 5"
            fill="none"
            stroke={color}
            strokeWidth={strokeWidth}
          />

          {/* Interior Pocket Division Stitch Line */}
          <line
            x1="3"
            y1="9.5"
            x2="21"
            y2="9.5"
            stroke={knockout}
            data-cutout={isSolid ? "stroke" : undefined}
            strokeWidth={strokeWidth}
          />
        </motion.g>

        {/* Magnetic Clasp Flap & Snap Stud */}
        <motion.g
          className="wallet-clasp" stroke={claspColor} fill={originalColor ? claspColor : undefined}
          style={{
            transformBox: "view-box",
            originX: "18px", originY: "14px",
            willChange: "transform",
          }}
        >
          <path
            d="M 16 11.5 H 21.5 V 16.5 H 16 A 2.5 2.5 0 0 1 16 11.5 Z"
            fill={filled ? (isSolid ? "var(--snapicon-cutout, var(--card, #FFFFFF))" : color) : "none"}
            stroke={knockout}
            data-cutout={isSolid ? "both" : undefined}
            strokeWidth={strokeWidth}
          />
          <circle
            cx="18"
            cy="14"
            r="1"
            fill={isSolid ? color : knockout}
            data-cutout={isSolid ? "fill" : undefined}
            stroke="none"
          />
        </motion.g>
        </g>
      </motion.svg>
    );
  },
);

WalletIcon.displayName = "WalletIcon";
export default WalletIcon;
