import { ConvexProvider, PublicConvexProvider } from "./convex.tsx";
import { ThemeProvider } from "./theme.tsx";
import { useEffect } from "react";
import { toast } from "sonner";
import { Toaster } from "../ui/sonner.tsx";
import { TooltipProvider } from "../ui/tooltip.tsx";

/** Some buttons do not wait for their result. Without this, a refused action would look like it worked. */
function NotAvailableNotice() {
  useEffect(() => {
    const onRejection = (event: PromiseRejectionEvent) => {
      if (event.reason?.name !== "NotAvailableError") return;
      event.preventDefault();
      toast.error(event.reason.message, { id: "not-available" });
    };
    window.addEventListener("unhandledrejection", onRejection);
    return () => window.removeEventListener("unhandledrejection", onRejection);
  }, []);
  return null;
}

export function DefaultProviders({ children }: { children: React.ReactNode }) {
  return (
    <ConvexProvider>
      <TooltipProvider>
        <ThemeProvider>
          <Toaster />
          <NotAvailableNotice />
          {children}
        </ThemeProvider>
      </TooltipProvider>
    </ConvexProvider>
  );
}

export function PublicProviders({ children }: { children: React.ReactNode }) {
  return (
    <PublicConvexProvider>
      <TooltipProvider>
        <ThemeProvider>
          <Toaster />
          <NotAvailableNotice />
          {children}
        </ThemeProvider>
      </TooltipProvider>
    </PublicConvexProvider>
  );
}
