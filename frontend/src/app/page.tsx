"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/AuthProvider";

export default function HomePage() {
  const router = useRouter();
  const { user, workspaces, loading } = useAuth();

  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace("/auth");
      return;
    }
    if (workspaces.length > 0) {
      router.replace(`/w/${workspaces[0].id}`);
    }
  }, [loading, user, workspaces, router]);

  return (
    <main className="flex min-h-dvh items-center justify-center bg-[var(--bg)] p-6">
      <div className="fk-panel max-w-md space-y-2 p-6 text-center">
        <h1 className="text-lg font-semibold">Membuka Flowkestra</h1>
        <p className="text-sm text-[var(--text-muted)]">
          Menyiapkan workspace aktif dan memeriksa sesi akun Anda.
        </p>
      </div>
    </main>
  );
}
