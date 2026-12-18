"use client";

import { forwardRef, useImperativeHandle, useCallback, useId, useEffect } from "react";
import type { AnimatedIconHandle, AnimatedIconProps } from "./types";
import { motion, useAnimate } from "motion/react";

// Uses pure Cubic Beziers (C) instead of Arcs (A) so the flap interpolates at 60fps without snapping
const FLAP_CLOSED = "M 2.5 6.5 L 10.6 12.2 C 11.4 12.8 12.6 12.8 13.4 12.2 L 21.5 6.5";
const FLAP_OPEN = "M 2.5 6.5 L 10.6 1.6 C 11.4 1.0 12.6 1.0 13.4 1.6 L 21.5 6.5";

// Baked-in coordinates (x=6 to 18, y=5.5 to 15) so Motion never overrides an SVG `x` attribute
const LETTER_CARD_PATH =
  "M 7.5 5.5 H 16.5 A 1.5 1.5 0 0 1 18 7 V 15 H 6 V 7 A 1.5 1.5 0 0 1 7.5 5.5 Z";

export interface MailIconProps extends AnimatedIconProps {}

export const MailIcon = forwardRef<AnimatedIconHandle, MailIconProps>(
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
    const contrastColor = isSolidDark ? activeCutout : color;
    const envStroke = originalColor ? "#2563EB" : color;
    const envFill = originalColor ? "#3B82F6" : isSolid ? color : "none";
    // Only Solid draws the flap as a cutout; on the Light tint it stays inked.
    const flapColor = originalColor ? "#1D4ED8" : contrastColor;
    const letterCardFill = originalColor ? "#FFFFFF" : contrastColor;
    const letterCardStroke = originalColor ? "#CBD5E1" : color;
    const letterLine1 = originalColor ? "#EF4444" : color;
    const letterLine2 = originalColor ? "#3B82F6" : color;
    const rawId = useId().replace(/:/g, "");
    const pocketClipId = `mail-pocket-clip-${rawId}`;
    const occlusionMaskId = `mail-occlusion-mask-${rawId}`;

    const start = useCallback(() => {
      if (!scope.current) return;
      // 1. Flap smoothly hinges upward using cubic-bezier interpolation
      animate(
        ".mail-flap",
        { d: FLAP_OPEN },
        {
          duration: 0.34,
          ease: [0.22, 1, 0.36, 1],
        },
      );

      // 2. Receipt/Letter rises strictly straight up from inside the center V-pocket (zero X movement)
      animate(
        ".mail-letter-group",
        {
          y: -3.5,
          opacity: 1,
        },
        {
          duration: 0.46,
          delay: 0.05,
          ease: [0.16, 1, 0.3, 1],
        },
      );

      // 3. Synchronized mask cutout rises at the exact same vertical curve
      animate(
        ".mail-letter-mask",
        {
          y: -3.5,
          opacity: 1,
        },
        {
          duration: 0.46,
          delay: 0.05,
          ease: [0.16, 1, 0.3, 1],
        },
      );
    }, [animate]);

    const stop = useCallback(() => {
      if (!scope.current) return;
      try {
       // 1. Receipt/Letter glides straight back down into the pocket
      animate(
        ".mail-letter-group",
        {
          y: 5.5,
          opacity: 0,
        },
        {
          duration: 0.26,
          ease: [0.4, 0, 0.2, 1],
        },
      );

      animate(
        ".mail-letter-mask",
        {
          y: 5.5,
          opacity: 0,
        },
        {
          duration: 0.26,
          ease: [0.4, 0, 0.2, 1],
        },
      );

      // 2. Flap folds smoothly back down over the pocket
      animate(
        ".mail-flap",
        { d: FLAP_CLOSED },
        {
          duration: 0.32,
          delay: 0.04,
          ease: [0.22, 1, 0.36, 1],
        },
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
        <defs>
          {/* CLIP 1: V-Pocket mouth — Cuts off the bottom of the letter along the exact front V-fold */}
          <clipPath id={pocketClipId}>
            <path d="M 1 -8 H 23 V 6.5 L 13.4 12.2 C 12.6 12.8 11.4 12.8 10.6 12.2 L 1 6.5 Z" />
          </clipPath>

          {/* MASK 2: Hides the envelope's top border & open flap behind the rising receipt/letter */}
          <mask
            id={occlusionMaskId}
            maskUnits="userSpaceOnUse"
            x="-2"
            y="-8"
            width="28"
            height="32"
          >
            <rect x="-2" y="-8" width="28" height="32" fill="white" />
            <g clipPath={`url(#${pocketClipId})`}>
              <motion.g
                className="mail-letter-mask"
                initial={{ y: 5.5, opacity: 0 }}
              >
                <path
                  d={LETTER_CARD_PATH}
                  fill="black"
                  stroke="black"
                  strokeWidth={strokeWidth}
                />
              </motion.g>
            </g>
          </mask>
        </defs>

        {/* 1. Envelope Body & Hinged Flap (Occluded behind the rising letter) */}
        <g mask={`url(#${occlusionMaskId})`}>
          <rect
            x="2"
            y="5"
            width="20"
            height="15"
            rx="2"
            fill={envFill}
            fillOpacity={isFullFill ? 1 : originalColor ? 0.2 : isSolidDark ? 1 : 0.22}
            stroke={envStroke}
            strokeWidth={strokeWidth}
          />
          <motion.path
            className="mail-flap"
            d={FLAP_CLOSED}
            stroke={flapColor}
            strokeWidth={strokeWidth}
            initial={{ d: FLAP_CLOSED }}
          />
        </g>

        {/* 2. Emerging Receipt / Mail Sheet (Strictly vertical emergence from inside the V-pocket) */}
        <g clipPath={`url(#${pocketClipId})`}>
          <motion.g
            className="mail-letter-group"
            initial={{ y: 5.5, opacity: 0 }}
          >
            {/* Receipt / Letter Outer Card */}
            <path
              d={LETTER_CARD_PATH}
              fill={letterCardFill}
              fillOpacity={isFullFill ? 1 : originalColor || isSolidDark ? 1 : 0.08}
              stroke={letterCardStroke}
              strokeWidth={strokeWidth * 0.9}
            />

            {/* Receipt Content Lines */}
            <line
              x1="8.8"
              y1="8.5"
              x2="15.2"
              y2="8.5"
              stroke={letterLine1}
              strokeWidth={strokeWidth * 0.75}
            />
            <line
              x1="8.8"
              y1="11"
              x2="13.2"
              y2="11"
              stroke={letterLine2}
              strokeWidth={strokeWidth * 0.75}
            />
          </motion.g>
        </g>

        {/* 3. Permanent Front V-Pocket Lip */}
        <path
          d={FLAP_CLOSED}
          stroke={flapColor}
          strokeWidth={strokeWidth}
          style={{ pointerEvents: "none" }}
        />
        </g>
      </motion.svg>
    );
  },
);

MailIcon.displayName = "MailIcon";
export default MailIcon;