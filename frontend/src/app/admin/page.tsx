import type { Metadata } from "next";
import { AdminView } from "@/fitur/admin/AdminView";

export const metadata: Metadata = { title: "Admin & Langganan (Usulan PRD)" };

export default function AdminPage() {
  return <AdminView />;
}
