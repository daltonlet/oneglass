"use client";

import { createContext } from "react";

export interface RefractionGroupContextValue {
  inGroup: boolean;
  gap: number;
}

export const RefractionGroupContext =
  createContext<RefractionGroupContextValue>({
    inGroup: false,
    gap: 0,
  });
