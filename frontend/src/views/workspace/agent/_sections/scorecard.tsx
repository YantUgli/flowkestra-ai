import { useSearchParams } from "react-router-dom";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs.tsx";
import AnalyticsSection from "./analytics.tsx";
import HistorySection from "./history.tsx";

type ScorecardTab = "overview" | "activity";

function parseTab(raw: string | null): ScorecardTab {
  return raw === "activity" ? "activity" : "overview";
}

export default function ScorecardSection() {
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
      <TabsList variant="segmented" aria-label="Scorecard views">
        <TabsTrigger value="overview">Scorecard</TabsTrigger>
        <TabsTrigger value="activity">Activity Log</TabsTrigger>
      </TabsList>

      <TabsContent value="overview" className="mt-0">
        <AnalyticsSection />
      </TabsContent>

      <TabsContent value="activity" className="mt-0">
        <HistorySection />
      </TabsContent>
    </Tabs>
  );
}
