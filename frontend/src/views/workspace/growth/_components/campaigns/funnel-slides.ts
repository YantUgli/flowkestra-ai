import type { EnrichedFunnelCard, EnrichedFunnelStage } from "./funnel-rail.tsx";

export interface FunnelSlide {
  kind: "master" | "card";
  stageLabel?: string;
  card?: EnrichedFunnelCard;
}

export function buildFunnelSlides(stages: EnrichedFunnelStage[]): FunnelSlide[] {
  const slides: FunnelSlide[] = [{ kind: "master" }];
  for (const stage of stages) {
    for (const card of stage.cards) {
      slides.push({ kind: "card", stageLabel: stage.label, card });
    }
  }
  return slides;
}
