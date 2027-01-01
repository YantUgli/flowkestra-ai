import { useCallback, useMemo, useState, type ReactNode } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog.tsx";
import { GiaGuidedPopupBody } from "./gia-guided-popup-body.tsx";
import type { GiaGuidedPopupRequest } from "./gia-popup-types.ts";
import { GiaPopupContext, type GiaPopupContextValue } from "./use-gia-popup.ts";

export function GiaPopupProvider({ children }: { children: ReactNode }) {
  const [active, setActive] = useState<{
    key: number;
    request: GiaGuidedPopupRequest;
  } | null>(null);

  const openPopup = useCallback((request: GiaGuidedPopupRequest) => {
    setActive((prev) => ({
      key: (prev?.key ?? 0) + 1,
      request,
    }));
  }, []);

  const closePopup = useCallback(() => {
    setActive(null);
  }, []);

  const value = useMemo<GiaPopupContextValue>(
    () => ({
      openPopup,
      closePopup,
      isOpen: active !== null,
    }),
    [openPopup, closePopup, active],
  );

  return (
    <GiaPopupContext.Provider value={value}>
      {children}
      <Dialog
        open={active !== null}
        onOpenChange={(open) => {
          if (!open) closePopup();
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto p-5 sm:max-w-2xl">
          <DialogHeader className="sr-only">
            <DialogTitle>{active?.request.title || "GIA Guided Session"}</DialogTitle>
            <DialogDescription>
              {active?.request.subtitle ||
                "Step-by-step interactive session guided by GIA."}
            </DialogDescription>
          </DialogHeader>
          {active && (
            <GiaGuidedPopupBody
              key={active.key}
              request={active.request}
              variant="dialog"
              onClose={closePopup}
            />
          )}
        </DialogContent>
      </Dialog>
    </GiaPopupContext.Provider>
  );
}
