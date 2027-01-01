export type BrowserInteractiveElement = {
  index: number;
  tag: string;
  type?: string;
  label: string;
  href?: string;
  x: number;
  y: number;
  width: number;
  height: number;
};

export type BrowserSnapshot = {
  ok: boolean;
  url: string;
  title: string;
  text: string;
  interactiveElements: BrowserInteractiveElement[];
  screenshotDataUrl?: string;
  viewport?: { width: number; height: number };
  error?: string;
};

export type HtmlAuditEmbeddedFormSpec = {
  slug: string;
  found: boolean;
  status?: string;
  title?: string;
  description?: string;
  submitButtonText?: string;
  accentColor?: string;
  fields?: Array<{
    key: string;
    label: string;
    type: string;
    required?: boolean;
    placeholder?: string;
    options?: string[];
  }>;
};
