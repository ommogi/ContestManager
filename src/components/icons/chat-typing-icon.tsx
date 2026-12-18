"use client";

import { forwardRef, useImperativeHandle, useCallback, useEffect } from "react";
import type { AnimatedIconHandle, AnimatedIconProps } from "./types";
import { motion, useAnimate } from "motion/react";

export interface ChatTypingIconProps extends AnimatedIconProps {}

export const ChatTypingIcon = forwardRef<AnimatedIconHandle, ChatTypingIconProps>(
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
    const isSolid = filled || originalColor;
    const brandColor = originalColor ? "#0EA5E9" : color;

    const start = useCallback(async () => {
      if (!scope.current) return;
      // 1. Bubble organic squash & stretch
      const bubble = animate(
        ".typing-bubble",
        {
          scale: [1, 1.04, 0.98, 1],
        },
        { duration: 0.65, ease: [0.22, 1, 0.36, 1] },
      );

      // 2. Sequential 3-dot typing wave
      const dot1 = animate(
        ".typing-dot-1",
        { y: [0, -3.2, 0.8, 0], opacity: [0.6, 1, 0.6] },
        { duration: 0.55, ease: "easeInOut" },
      );

      const dot2 = animate(
        ".typing-dot-2",
        { y: [0, -3.2, 0.8, 0], opacity: [0.6, 1, 0.6] },
        { duration: 0.55, delay: 0.12, ease: "easeInOut" },
      );

      const dot3 = animate(
        ".typing-dot-3",
        { y: [0, -3.2, 0.8, 0], opacity: [0.6, 1, 0.6] },
        { duration: 0.55, delay: 0.24, ease: "easeInOut" },
      );

      await Promise.all([bubble, dot1, dot2, dot3]);
    }, [animate]);

    const stop = useCallback(() => {
      if (!scope.current) return;
      try {
       animate(".typing-bubble", { scale: 1 }, { type: "spring", stiffness: 360, damping: 24 });
      [".typing-dot-1", ".typing-dot-2", ".typing-dot-3"].forEach((dot) => {
        animate(dot, { y: 0, opacity: 1 }, { type: "spring", stiffness: 360, damping: 24 });
      });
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
        stroke={brandColor}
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
        <motion.g
          className="typing-bubble"
          style={{
            transformBox: "view-box",
            originX: "12px", originY: "12px",
            willChange: "transform",
          }}
        >
          {/* Chat Speech Bubble */}
          <path
            d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8v.5z"
            fill={isSolid ? brandColor : "none"}
            fillOpacity={isFullFill ? 1 : filled === "light" ? 0.22 : 1}
          />

          {/* Typing Dot 1 */}
          <motion.circle
            className="typing-dot-1"
            cx="8.5"
            cy="11.5"
            r="1.25"
            fill={isSolid ? (originalColor ? "#FFFFFF" : "var(--snapicon-cutout, var(--card, #FFFFFF))") : brandColor}
            stroke="none"
            data-cutout={isSolid && !originalColor ? "fill" : undefined}
            style={{ willChange: "transform" }}
          />

          {/* Typing Dot 2 */}
          <motion.circle
            className="typing-dot-2"
            cx="12"
            cy="11.5"
            r="1.25"
            fill={isSolid ? (originalColor ? "#FFFFFF" : "var(--snapicon-cutout, var(--card, #FFFFFF))") : brandColor}
            stroke="none"
            data-cutout={isSolid && !originalColor ? "fill" : undefined}
            style={{ willChange: "transform" }}
          />

          {/* Typing Dot 3 */}
          <motion.circle
            className="typing-dot-3"
            cx="15.5"
            cy="11.5"
            r="1.25"
            fill={isSolid ? (originalColor ? "#FFFFFF" : "var(--snapicon-cutout, var(--card, #FFFFFF))") : brandColor}
            stroke="none"
            data-cutout={isSolid && !originalColor ? "fill" : undefined}
            style={{ willChange: "transform" }}
          />
        </motion.g>
        </g>
      </motion.svg>
    );
  },
);

ChatTypingIcon.displayName = "ChatTypingIcon";
export default ChatTypingIcon;
