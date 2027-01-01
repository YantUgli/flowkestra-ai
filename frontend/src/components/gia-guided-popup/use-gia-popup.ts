import { createContext, useContext } from "react";
import type { GiaGuidedPopupRequest } from "./gia-popup-types.ts";

export type GiaPopupContextValue = {
  openPopup: (request: GiaGuidedPopupRequest) => void;
  closePopup: () => void;
  isOpen: boolean;
};

export const GiaPopupContext = createContext<GiaPopupContextValue | null>(null);

export function useOptionalGiaPopup(): GiaPopupContextValue | null {
  return useContext(GiaPopupContext);
}
