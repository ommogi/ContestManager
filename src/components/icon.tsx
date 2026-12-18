"use client";

import { useImperativeHandle, useRef } from "react";
import { useReducedMotion } from "motion/react";
import type { ComponentType, Ref } from "react";
import type { AnimatedIconHandle, AnimatedIconProps } from "@/components/icons/types";

type IconComponent = ComponentType<AnimatedIconProps & { ref?: Ref<AnimatedIconHandle> }>;

/** Icono Snapicon que respeta «reducir movimiento» del sistema, también cuando se anima por ref. */
export function Icon({
  as: Component,
  size = 18,
  trigger = "hover",
  ref,
  ...props
}: AnimatedIconProps & { as: IconComponent; ref?: Ref<AnimatedIconHandle> }) {
  const reduce = useReducedMotion();
  const inner = useRef<AnimatedIconHandle>(null);
  useImperativeHandle(ref, () => ({
    startAnimation: () => {
      if (!reduce) inner.current?.startAnimation();
    },
    stopAnimation: () => inner.current?.stopAnimation(),
  }), [reduce]);
  return <Component size={size} trigger={reduce ? "manual" : trigger} ref={inner} aria-hidden {...props} />;
}
