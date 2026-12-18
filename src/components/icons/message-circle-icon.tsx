"use client";

import { forwardRef, useImperativeHandle, useCallback, useEffect } from "react";
import type { AnimatedIconHandle, AnimatedIconProps } from "./types";
import { motion, useAnimate } from "motion/react";

export interface MessageCircleIconProps extends AnimatedIconProps {}

export const MessageCircleIcon = forwardRef<AnimatedIconHandle, MessageCircleIconProps>(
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
      // 1. Speech bubble gentle elastic expansion
      const bubbleAnim = animate(
        ".msg-bubble",
        {
          scale: [1, 1.04, 0.98, 1],
        },
        {
          duration: 0.7,
          ease: "easeInOut",
        },
      );

      // 2. Sequential typing dots wave (like active messaging typing indicator)
      const dot1 = animate(
        ".msg-dot-1",
        { y: [0, -3.5, 0], scale: [1, 1.25, 1] },
        { duration: 0.45, ease: "easeInOut" },
      );
      const dot2 = animate(
        ".msg-dot-2",
        { y: [0, -3.5, 0], scale: [1, 1.25, 1] },
        { duration: 0.45, delay: 0.12, ease: "easeInOut" },
      );
      const dot3 = animate(
        ".msg-dot-3",
        { y: [0, -3.5, 0], scale: [1, 1.25, 1] },
        { duration: 0.45, delay: 0.24, ease: "easeInOut" },
      );

      await Promise.all([bubbleAnim, dot1, dot2, dot3]);
    }, [animate]);

    const stop = useCallback(() => {
      if (!scope.current) return;
      try {
       animate(".msg-bubble", { scale: 1 }, { duration: 0.2 });
      animate(".msg-dot", { y: 0, scale: 1 }, { duration: 0.2 });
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
        {/* Main Chat Bubble Frame */}
        <motion.path
          className="msg-bubble"
          d="M 7.9 20 A 9 9 0 1 0 4 16.1 L 2 22 Z"
          fill={filled ? color : "none"}
          fillOpacity={isFullFill ? 1 : filled && filled !== "dark" && filled !== true ? 0.22 : undefined}
          stroke={color}
          strokeWidth={strokeWidth}
          style={{
            transformBox: "view-box",
            originX: "12px", originY: "12px",
            willChange: "transform",
          }}
        />

        {/* Typing Dots Group */}
        {(() => {
          const isSolid = filled === "dark" || filled === true;
          const dotCol = isSolid ? "var(--snapicon-cutout, var(--color-card, #FFFFFF))" : color;
          return (
            <g>
              {/* Dot 1 */}
              <motion.circle
                className="msg-dot msg-dot-1"
                cx="8"
                cy="12"
                r="1"
                fill={dotCol}
                stroke={dotCol}
                data-cutout={isSolid ? "both" : undefined}
                strokeWidth={0.5}
                style={{
                  transformBox: "view-box",
                  originX: "8px", originY: "12px",
                  willChange: "transform",
                }}
              />
              {/* Dot 2 */}
              <motion.circle
                className="msg-dot msg-dot-2"
                cx="12"
                cy="12"
                r="1"
                fill={dotCol}
                stroke={dotCol}
                data-cutout={isSolid ? "both" : undefined}
                strokeWidth={0.5}
                style={{
                  transformBox: "view-box",
                  originX: "12px", originY: "12px",
                  willChange: "transform",
                }}
              />
              {/* Dot 3 */}
              <motion.circle
                className="msg-dot msg-dot-3"
                cx="16"
                cy="12"
                r="1"
                fill={dotCol}
                stroke={dotCol}
                data-cutout={isSolid ? "both" : undefined}
                strokeWidth={0.5}
                style={{
                  transformBox: "view-box",
                  originX: "16px", originY: "12px",
                  willChange: "transform",
                }}
              />
            </g>
          );
        })()}
        </g>
      </motion.svg>
    );
  },
);

MessageCircleIcon.displayName = "MessageCircleIcon";
export default MessageCircleIcon;
