import { Suspense, lazy, type ComponentProps } from "react";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import type NotionBlockEditorComponent from "./notion-block-editor.tsx";

const LazyEditor = lazy(() => import("./notion-block-editor.tsx"));

export type LazyNotionBlockEditorProps = ComponentProps<typeof NotionBlockEditorComponent>;

/** Lazily loads the rich BlockNote editor only when a document/note editor mounts. */
export default function LazyNotionBlockEditor(props: LazyNotionBlockEditorProps) {
  return (
    <Suspense
      fallback={
        <div className="space-y-2.5 p-4">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-5/6" />
        </div>
      }
    >
      <LazyEditor {...props} />
    </Suspense>
  );
}
