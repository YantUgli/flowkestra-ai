import { useSearchParams } from "react-router-dom";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs.tsx";
import ChannelsSection from "./channels.tsx";
import FilesSection from "./files.tsx";
import IntegrationsSection from "./integrations.tsx";

const ACCESS_TABS = ["apps", "channels", "files"] as const;
type AccessTab = (typeof ACCESS_TABS)[number];

function resolveAccessTab(raw: string | null): AccessTab {
  return raw && (ACCESS_TABS as readonly string[]).includes(raw) ? (raw as AccessTab) : "apps";
}

export default function AccessSection() {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = resolveAccessTab(searchParams.get("tab"));

  const handleTabChange = (value: string) => {
    const next = new URLSearchParams(searchParams);
    next.set("tab", resolveAccessTab(value));
    setSearchParams(next, { replace: true });
  };

  return (
    <Tabs value={activeTab} onValueChange={handleTabChange} className="space-y-4">
      <TabsList>
        <TabsTrigger value="apps" className="cursor-pointer">
          Apps &amp; Tools
        </TabsTrigger>
        <TabsTrigger value="channels" className="cursor-pointer">
          Channels
        </TabsTrigger>
        <TabsTrigger value="files" className="cursor-pointer">
          Knowledge &amp; Files
        </TabsTrigger>
      </TabsList>

      <TabsContent value="apps" className="mt-0">
        <IntegrationsSection />
      </TabsContent>
      <TabsContent value="channels" className="mt-0">
        <ChannelsSection />
      </TabsContent>
      <TabsContent value="files" className="mt-0">
        <FilesSection />
      </TabsContent>
    </Tabs>
  );
}
