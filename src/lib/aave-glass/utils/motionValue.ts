import type { MotionValueLike } from "../types";

export function isMotionValue<T = number>(
  value: unknown,
): value is MotionValueLike<T> {
  return (
    typeof value === "object" &&
    value !== null &&
    "get" in value &&
    "on" in value
  );
}

export function resolveMotionValue<T = number>(
  value: T | MotionValueLike<T>,
): T {
  if (isMotionValue(value)) {
    return value.get() as T;
  }
  return value as T;
}
