"use client";

import dynamic from "next/dynamic";

const FlowkestraApp = dynamic(() => import("../../App.tsx"), {
  ssr: false,
  loading: () => (
    <div className="flex min-h-screen flex-col items-center justify-center gap-2.5 bg-background p-6 text-foreground">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/fk-logo-symbol-multicolor.svg" alt="" className="size-9 object-contain" />
      <p className="text-xs font-medium text-muted-foreground">Loading Flowkestra...</p>
    </div>
  ),
});

export default function CatchAllPage() {
  return <FlowkestraApp />;
}
