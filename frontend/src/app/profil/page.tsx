import type { Metadata } from "next";
import { ProfilView } from "@/fitur/profil/ProfilView";

export const metadata: Metadata = { title: "Profil Perusahaan" };

export default function ProfilPage() {
  return <ProfilView />;
}
