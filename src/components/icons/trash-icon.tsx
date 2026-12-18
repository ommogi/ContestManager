"use client";

import {
  forwardRef,
  useImperativeHandle,
  useCallback,
  useEffect,
  useId,
  useState,
} from "react";
import type { AnimatedIconHandle, AnimatedIconProps } from "./types";
import { motion, useAnimate } from "motion/react";

const CAN_BODY_PATH =
  "M 19 6 L 19 20 C 19 21.1 18.1 22 17 22 L 7 22 C 5.9 22 5 21.1 5 20 L 5 6 Z";

export interface TrashIconProps extends AnimatedIconProps {}

export const TrashIcon = forwardRef<AnimatedIconHandle, TrashIconProps>(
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
    const clipId = useId();
    const [isHoverFilled, setIsHoverFilled] = useState(false);

    const isOutline = !filled && !originalColor;
    const isLight = filled === "light" && !originalColor;
    const isDark = (filled === "dark" || filled === true) && !originalColor;
    const useRed = color === "currentColor" || originalColor;
    const activeCutout =
      cutoutColor ?? "var(--snapicon-cutout, var(--card, #FFFFFF))";

    const lidStroke = originalColor
      ? "#DC2626"
      : isDark
        ? useRed
          ? "#7F1D1D"
          : color
        : isLight
          ? useRed
            ? "#DC2626"
            : color
          : color;
    const canStroke = lidStroke;
    const canFill = originalColor
      ? "#EF4444"
      : isDark
        ? useRed
          ? "#991B1B"
          : color
        : isLight
          ? useRed
            ? "#EF4444"
            : color
          : "none";
    const canFillOpacity = originalColor ? 0.96 : isDark ? 1 : isLight ? 0.24 : 0;
    const ribStroke = originalColor
      ? "#FFFFFF"
      : isDark
        ? useRed
          ? "#FFFFFF"
          : activeCutout
        : isLight
          ? useRed
            ? "#DC2626"
            : color
          : color;

    const activeLidStroke =
      isOutline && isHoverFilled ? (useRed ? "#DC2626" : color) : lidStroke;
    const activeCanStroke =
      isOutline && isHoverFilled ? (useRed ? "#DC2626" : color) : canStroke;
    const activeRibStroke =
      isOutline && isHoverFilled ? "#FFFFFF" : ribStroke;

    useEffect(() => {
      setIsHoverFilled(false);
      if (!scope.current) return;
      if (isOutline) {
        animate(".trash-water", { y: 24, x: 0 }, { duration: 0 });
      }
    }, [isOutline, animate, scope]);

    const start = useCallback(async () => {
      if (!scope.current) return;
      if (isOutline) {
        setIsHoverFilled(true);
      }

      // 1. Subtle hinged lid lift
      const lidAnim = animate(
        ".trash-lid",
        {
          y: [0, -1.6, -1.1, 0],
          rotate: [0, -10, -7, 0],
        },
        {
          duration: 0.6,
          ease: [0.22, 1, 0.36, 1],
        },
      );

      // 2. Gentle micro-wobble of the bin body
      const canAnim = animate(
        ".trash-can",
        {
          rotate: [0, -1.8, 1.4, 0],
        },
        {
          duration: 0.6,
          ease: "easeInOut",
        },
      );

      if (isOutline) {
        const waterAnim = animate(
          ".trash-water",
          { y: [24, -0.5, 0], x: [0, -10, -5, -8] },
          { duration: 0.62, ease: [0.22, 1, 0.36, 1] },
        );
        await Promise.all([lidAnim, canAnim, waterAnim]);
      } else {
        await Promise.all([lidAnim, canAnim]);
      }
    }, [animate, scope, isOutline]);

    const stop = useCallback(() => {
      setIsHoverFilled(false);
      if (!scope.current) return;
      try {
       animate(
        ".trash-lid",
        { y: 0, rotate: 0 },
        { type: "spring", stiffness: 360, damping: 24, mass: 0.5 },
      );
      animate(
        ".trash-can",
        { rotate: 0 },
        { type: "spring", stiffness: 360, damping: 24, mass: 0.5 },
      );
      if (isOutline) {
        animate(
          ".trash-water",
          { y: 24, x: 0 },
          { duration: 0.32, ease: [0.4, 0, 0.2, 1] },
        );
      }
      } catch {}
    }, [animate, scope, isOutline]);

    useImperativeHandle(ref, () => ({
      startAnimation: start,
      stopAnimation: stop,
    }));

    // trigger="loop": replay continuously until unmounted or trigger changes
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
        <defs>
          <clipPath id={clipId}>
            <path d={CAN_BODY_PATH} />
          </clipPath>
        </defs>

        {/* Lid group: handle + top bar */}
        <motion.g
          className="trash-lid"
          stroke={activeLidStroke}
          style={{
            transformBox: "view-box",
            originX: 4 / 24,
            originY: 6 / 24,
            transition: "stroke 260ms ease",
            willChange: "transform",
          }}
        >
          <path d="M3 6h18" />
          <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
        </motion.g>

        {/* Can body */}
        <motion.g
          className="trash-can"
          style={{
            transformBox: "view-box",
            originX: 0.5,
            originY: 21 / 24,
            willChange: "transform",
          }}
        >
          {isOutline && (
            <g clipPath={`url(#${clipId})`}>
              <motion.path
                className="trash-water"
                d="M 0 3 C 4 0.5, 8 5.5, 12 3 C 16 0.5, 20 5.5, 24 3 C 28 0.5, 32 5.5, 36 3 C 40 0.5, 44 5.5, 48 3 L 48 32 L 0 32 Z"
                fill={useRed ? "#EF4444" : color}
                stroke="none"
                initial={{ y: 24, x: 0 }}
                style={{ willChange: "transform" }}
              />
            </g>
          )}
          <path
            className="trash-outline"
            d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"
            stroke={activeCanStroke}
            fill={canFill}
            fillOpacity={isFullFill ? 1 : canFillOpacity}
            style={{ transition: "stroke 260ms ease" }}
          />
          <line
            className="trash-rib"
            x1="10"
            x2="10"
            y1="11"
            y2="17"
            stroke={activeRibStroke}
            data-cutout={isDark && !useRed ? "stroke" : undefined}
            style={{ transition: "stroke 260ms ease" }}
          />
          <line
            className="trash-rib"
            x1="14"
            x2="14"
            y1="11"
            y2="17"
            stroke={activeRibStroke}
            data-cutout={isDark && !useRed ? "stroke" : undefined}
            style={{ transition: "stroke 260ms ease" }}
          />
        </motion.g>
        </g>
      </motion.svg>
    );
  },
);

TrashIcon.displayName = "TrashIcon";
export default TrashIcon;
