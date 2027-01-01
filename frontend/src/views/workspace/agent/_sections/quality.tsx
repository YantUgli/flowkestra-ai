import { useSearchParams } from "react-router-dom";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs.tsx";
import AutoImproveSection from "./auto-improve.tsx";
import EvaluateSection from "./evaluate.tsx";

type QualityTab = "log" | "checks";

function parseTab(raw: string | null): QualityTab {
  return raw === "checks" ? "checks" : "log";
}

export default function QualitySection() {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = parseTab(searchParams.get("tab"));

  const handleTabChange = (value: string) => {
    const nextTab = parseTab(value);
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set("tab", nextTab);
        return next;
      },
      { replace: true },
    );
  };

  return (
    <Tabs value={activeTab} onValueChange={handleTabChange} className="space-y-4">
      <TabsList variant="segmented" aria-label="Quality views">
        <TabsTrigger value="log">Auto-Fix Log</TabsTrigger>
        <TabsTrigger value="checks">Accuracy Checks</TabsTrigger>
      </TabsList>

      <TabsContent value="log" className="mt-0">
        <AutoImproveSection />
      </TabsContent>

      <TabsContent value="checks" className="mt-0">
        <EvaluateSection />
      </TabsContent>
    </Tabs>
  );
}
