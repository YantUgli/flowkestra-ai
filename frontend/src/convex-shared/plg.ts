export type DiagnosticPillar = {
  name: string;
  score: number;
  finding: string;
};

export type PublicDiagnosticResult = {
  url: string;
  businessName: string;
  summary: string;
  overallScore: number;
  pillars: DiagnosticPillar[];
  recommendedAsset: "form" | "rotator";
  draftTitle: string;
  draftDescription: string;
  draftFields: Array<{ label: string; type: string; placeholder: string }>;
  draftWhatsappMessage: string;
};
