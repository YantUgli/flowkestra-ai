import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { IntegrationActionCard } from "@/components/integration-action-card.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Input } from "@/components/ui/input.tsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog.tsx";
import { INTEGRATIONS } from "@/convex/lib/integrations.ts";

type Props = {
  open: boolean;
  added: string[];
  onAdd: (slug: string) => void;
  onClose: () => void;
};

const ALL = "All";

export default function IntegrationCatalog({ open, added, onAdd, onClose }: Props) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState(ALL);

  const categories = useMemo(() => [ALL, ...new Set(INTEGRATIONS.map((i) => i.category))], []);
  const matches = INTEGRATIONS.filter((i) => {
    const text = `${i.name} ${i.description}`.toLowerCase();
    return (category === ALL || i.category === category) && text.includes(query.trim().toLowerCase());
  });

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-h-[85vh] gap-4 overflow-hidden sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Add integration</DialogTitle>
          <DialogDescription>Pick an app to connect to this agent.</DialogDescription>
        </DialogHeader>
        <div className="relative">
          <Search className="absolute top-2.5 left-3 size-4 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search integrations..."
            aria-label="Search integrations"
            className="pl-9"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {categories.map((c) => (
            <Button
              key={c}
              size="sm"
              variant={c === category ? "default" : "secondary"}
              onClick={() => setCategory(c)}
              className="h-7 cursor-pointer px-2.5 text-xs"
            >
              {c}
            </Button>
          ))}
        </div>
        <ul className="grid min-h-0 flex-1 gap-2 overflow-y-auto sm:grid-cols-2">
          {matches.length === 0 && (
            <li className="col-span-full py-8 text-center text-sm text-muted-foreground">
              No integrations match your search.
            </li>
          )}
          {matches.map((i) => {
            const isAdded = added.includes(i.slug);
            return (
              <li key={i.slug}>
                <IntegrationActionCard
                  slug={i.slug}
                  title={i.name}
                  description={i.description}
                  connected={isAdded}
                  disabled={isAdded}
                  onAction={() => onAdd(i.slug)}
                />
              </li>
            );
          })}
        </ul>
      </DialogContent>
    </Dialog>
  );
}
