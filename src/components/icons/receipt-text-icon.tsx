"use client";

import { forwardRef, useImperativeHandle, useCallback, useEffect } from "react";
import type { AnimatedIconHandle, AnimatedIconProps } from "./types";
import { motion, useAnimate } from "motion/react";

export interface ReceiptTextIconProps extends AnimatedIconProps {}

export const ReceiptTextIcon = forwardRef<
  AnimatedIconHandle,
  ReceiptTextIconProps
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

      // 1. Receipt Paper Body: Feeds out of the register with zigzag paper stretch
      const paperAnim = animate(
        ".receipt-paper",
        {
          y: [0, -2.5, 1.2, -0.4, 0],
          scaleY: [1, 1.08, 0.94, 1.02, 1],
        },
        {
          duration: 0.9,
          ease: "easeInOut",
          times: [0, 0.18, 0.54, 0.8, 1],
        },
      );

      // 2. Printed Text Lines: Sequentially expand from left margin like thermal printhead
      const line1 = animate(
        ".receipt-line-1",
        {
          scaleX: [0.4, 1.2, 0.95, 1],
          opacity: [0.4, 1, 0.9, 1],
        },
        {
          duration: 0.9,
          ease: "easeInOut",
          times: [0, 0.35, 0.7, 1],
        },
      );

      const line2 = animate(
        ".receipt-line-2",
        {
          scaleX: [0.4, 1.2, 0.95, 1],
          opacity: [0.4, 1, 0.9, 1],
        },
        {
          duration: 0.9,
          ease: "easeInOut",
          times: [0, 0.45, 0.78, 1],
        },
      );

      const line3 = animate(
        ".receipt-line-3",
        {
          scaleX: [0.4, 1.2, 0.95, 1],
          opacity: [0.4, 1, 0.9, 1],
        },
        {
          duration: 0.9,
          ease: "easeInOut",
          times: [0, 0.55, 0.85, 1],
        },
      );

      await Promise.all([paperAnim, line1, line2, line3]);
    }, [animate, scope]);

    const stop = useCallback(() => {
      if (!scope.current) return;

      try {
       animate(
        ".receipt-paper",
        { y: 0, scaleY: 1 },
        { type: "spring", stiffness: 320, damping: 24, mass: 0.5 },
      );
      animate(
        ".receipt-line-1, .receipt-line-2, .receipt-line-3",
        { scaleX: 1, opacity: 1 },
        { type: "spring", stiffness: 340, damping: 22, mass: 0.5 },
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

    const isSolid = filled === "dark" || filled === true;
    const cutoutColor = isSolid ? "var(--snapicon-cutout, var(--card, #FFFFFF))" : color;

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
        {/* Zigzag Serrated Receipt Paper (Pivoted at top 12px, 2px) */}
        <motion.path
          className="receipt-paper"
          d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z"
          fill={filled ? color : "none"}
          fillOpacity={isFullFill ? 1 : filled && !isSolid ? 0.22 : undefined}
          style={{
            transformBox: "view-box",
            originX: "12px", originY: "2px",
            willChange: "transform",
          }}
        />

        {/* Itemized Line 1 (M14 8H8) */}
        <motion.path
          className="receipt-line-1"
          d="M14 8H8"
          stroke={cutoutColor}
          data-cutout={isSolid ? "stroke" : undefined}
          style={{
            transformBox: "view-box",
            originX: "8px", originY: "8px",
            willChange: "transform, opacity",
          }}
        />

        {/* Itemized Line 2 (M16 12H8) */}
        <motion.path
          className="receipt-line-2"
          d="M16 12H8"
          stroke={cutoutColor}
          data-cutout={isSolid ? "stroke" : undefined}
          style={{
            transformBox: "view-box",
            originX: "8px", originY: "12px",
            willChange: "transform, opacity",
          }}
        />

        {/* Itemized Line 3 (M13 16H8) */}
        <motion.path
          className="receipt-line-3"
          d="M13 16H8"
          stroke={cutoutColor}
          data-cutout={isSolid ? "stroke" : undefined}
          style={{
            transformBox: "view-box",
            originX: "8px", originY: "16px",
            willChange: "transform, opacity",
          }}
        />
        </g>
      </motion.svg>
    );
  },
);

ReceiptTextIcon.displayName = "ReceiptTextIcon";
export default ReceiptTextIcon;
