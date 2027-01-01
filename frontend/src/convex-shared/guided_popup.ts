import type { BlueprintCustomerType } from "./lib/workspace_blueprint.ts";

export type SetupInterviewProfile = {
  companyName?: string;
  businessDescription?: string;
  customerType?: BlueprintCustomerType;
  currency?: string;
  websiteUrl?: string;
  keyOffers?: string[];
  goals?: string;
};
