"use client";

import { forwardRef, useImperativeHandle, useCallback, useEffect } from "react";
import type { AnimatedIconHandle, AnimatedIconProps } from "./types";
import { motion, useAnimate } from "motion/react";

export interface UserXIconProps extends AnimatedIconProps {}

export const UserXIcon = forwardRef<AnimatedIconHandle, UserXIconProps>(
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
      // 1. User Head: subtle rejection shake + recoil away from the X
      const headAnim = animate(
        ".userx-head",
        {
          x: [0, -1.8, 0.8, -0.4, 0],
          y: [0, 0.4, -0.2, 0],
          scale: [1, 0.94, 1.03, 1],
        },
        {
          duration: 0.78,
          ease: [0.22, 1, 0.36, 1],
          times: [0, 0.28, 0.62, 0.84, 1],
        },
      );

      // 2. User Shoulders/Torso: staggered recoil & compression
      const bodyAnim = animate(
        ".userx-body",
        {
          x: [0, -1.2, 0.4, 0],
          scaleX: [1, 0.95, 1.02, 1],
          scaleY: [1, 0.96, 1.02, 1],
        },
        {
          duration: 0.78,
          delay: 0.04,
          ease: [0.22, 1, 0.36, 1],
        },
      );

      // 3. X Cross Group: punchy elastic pop & rotation snap
      const xGroupAnim = animate(
        ".userx-badge",
        {
          scale: [1, 0.75, 1.28, 0.95, 1],
          rotate: [0, -12, 6, 0],
        },
        {
          duration: 0.78,
          ease: [0.22, 1, 0.36, 1],
          times: [0, 0.16, 0.5, 0.78, 1],
        },
      );

      // 4. First Slash (\): crisp sequential strike-through
      const slash1Anim = animate(
        ".userx-slash-1",
        {
          pathLength: [1, 0, 1],
        },
        {
          duration: 0.55,
          ease: [0.22, 1, 0.36, 1],
          times: [0, 0.2, 1],
        },
      );

      // 5. Second Slash (/): staggered cross-strike
      const slash2Anim = animate(
        ".userx-slash-2",
        {
          pathLength: [1, 0, 1],
        },
        {
          duration: 0.6,
          delay: 0.08,
          ease: [0.22, 1, 0.36, 1],
          times: [0, 0.2, 1],
        },
      );

      await Promise.all([
        headAnim,
        bodyAnim,
        xGroupAnim,
        slash1Anim,
        slash2Anim,
      ]);
    }, [animate]);

    const stop = useCallback(() => {
      if (!scope.current) return;
      try {
       animate(
        ".userx-head, .userx-body",
        { x: 0, y: 0, scale: 1, scaleX: 1, scaleY: 1 },
        { type: "spring", stiffness: 380, damping: 24 },
      );
      animate(
        ".userx-badge",
        { scale: 1, rotate: 0 },
        { type: "spring", stiffness: 400, damping: 24 },
      );
      animate(
        ".userx-slash-1, .userx-slash-2",
        { pathLength: 1 },
        { duration: 0.2 },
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
        {/* Decoupled User Head */}
        <motion.circle
          className="userx-head"
          cx="9"
          cy="7"
          r="4"
          fill={filled ? color : "none"}
          fillOpacity={isFullFill ? 1 : filled === "light" ? 0.22 : filled ? 1 : 0}
          stroke={color}
          strokeWidth={strokeWidth}
          style={{
            transformBox: "view-box",
            originX: "9px", originY: "7px",
            willChange: "transform",
          }}
        />

        {/* Decoupled User Shoulders / Torso */}
        <motion.path
          className="userx-body"
          d="M 16 21 V 19 C 16 16.79 14.21 15 12 15 H 6 C 3.79 15 2 16.79 2 19 V 21"
          fill={filled ? color : "none"}
          fillOpacity={isFullFill ? 1 : filled === "light" ? 0.22 : filled ? 1 : 0}
          stroke={color}
          strokeWidth={strokeWidth}
          style={{
            transformBox: "view-box",
            originX: "9px", originY: "18px",
            willChange: "transform",
          }}
        />

        {/* Sequential Strike-Through X Badge */}
        <motion.g
          className="userx-badge"
          style={{
            transformBox: "view-box",
            originX: "19.5px", originY: "10.5px",
            willChange: "transform",
          }}
        >
          <motion.path
            className="userx-slash-1"
            d="M 17 8 L 22 13"
            stroke={color}
            strokeWidth={strokeWidth}
          />
          <motion.path
            className="userx-slash-2"
            d="M 22 8 L 17 13"
            stroke={color}
            strokeWidth={strokeWidth}
          />
        </motion.g>
        </g>
      </motion.svg>
    );
  },
);

UserXIcon.displayName = "UserXIcon";
export default UserXIcon;