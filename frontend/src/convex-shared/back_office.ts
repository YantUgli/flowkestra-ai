export const BACK_OFFICE_PROVIDERS = [
  "mekari_jurnal",
  "accurate_online",
  "xero",
  "shopee",
  "tokopedia",
  "shopify",
] as const;

export type BackOfficeProviderId = (typeof BACK_OFFICE_PROVIDERS)[number];
