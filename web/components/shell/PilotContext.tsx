"use client";

import { createContext, useContext, type ReactNode } from "react";

// Pilot sürümü: ücret, bordro, belge, bahşiş, dosya yükleme ve hastalık izni kapalı (backend: PilotMode).
// Kapalı işin düğmesi hiç çizilmez; backend ayrıca reddeder.
const PilotContext = createContext(false);

export const PilotProvider = ({ pilot, children }: { pilot: boolean; children: ReactNode }) => (
  <PilotContext.Provider value={pilot}>{children}</PilotContext.Provider>
);

export const usePilot = () => useContext(PilotContext);
