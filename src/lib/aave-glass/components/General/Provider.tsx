"use client";

import { useCallback, useMemo, useRef, type ReactNode } from "react";
import {
  GlassContext,
  type ActiveLensRegistration,
} from "../../context/GlassContext";
import type { RefractionTargetRect } from "../../types";

export function Provider({ children }: { children: ReactNode }) {
  const activeLens = useRef<ActiveLensRegistration | null>(null);
  const version = useRef(0);
  const targets = useRef(new Map<HTMLElement, RefractionTargetRect>());
  const targetVersion = useRef(0);
  const bleedRef = useRef(0);
  const targetListeners = useRef(new Set<() => void>());

  const invalidateTargets = useCallback(() => {
    targetVersion.current++;
    for (const listener of targetListeners.current) listener();
  }, []);

  const register = useCallback((lens: ActiveLensRegistration) => {
    activeLens.current = lens;
    version.current++;
  }, []);

  const deregister = useCallback(() => {
    activeLens.current = null;
    version.current++;
  }, []);

  const upsertTarget = useCallback((el: HTMLElement, rect: RefractionTargetRect) => {
    targets.current.set(el, rect);
    invalidateTargets();
  }, [invalidateTargets]);

  const deregisterTarget = useCallback((el: HTMLElement) => {
    targets.current.delete(el);
    invalidateTargets();
  }, [invalidateTargets]);

  const subscribeTargets = useCallback((listener: () => void) => {
    targetListeners.current.add(listener);
    return () => {
      targetListeners.current.delete(listener);
    };
  }, []);

  const value = useMemo(
    () => ({
      register,
      deregister,
      activeLens,
      version,
      upsertTarget,
      deregisterTarget,
      invalidateTargets,
      subscribeTargets,
      targets,
      targetVersion,
      bleedRef,
    }),
    [
      register,
      deregister,
      upsertTarget,
      deregisterTarget,
      invalidateTargets,
      subscribeTargets,
    ],
  );

  return (
    <GlassContext.Provider value={value}>{children}</GlassContext.Provider>
  );
}
