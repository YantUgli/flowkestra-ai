"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { ROLE_META } from "@/api/mock";
import type { Role } from "@/api/types";
import { useAppState } from "./AppContext";
import { IconClose } from "./icons";

interface CommandItem {
  id: string;
  group: string;
  label: string;
  hint?: string;
  shortcut?: string;
  run: () => void;
}

export function CommandMenu({
  onToggleAi,
}: {
  onToggleAi: () => void;
}) {
  const router = useRouter();
  const {
    apiMode,
    liveApiBaseUrl,
    connectLiveDemo,
    refreshLiveWorkspace,
    switchToLocalDemo,
    commandOpen,
    setCommandOpen,
    businesses,
    activeBusinessId,
    switchBusiness,
    accounts,
    activeRole,
    setActiveRole,
    subAgents,
    activeAgentId,
    setActiveAgentId,
    setOnboardingOpen,
    startFeatureTour,
    mvpFocusMode,
    toggleMvpFocusMode,
    resetDemo,
    resolvedTheme,
    themePreference,
    motionPreference,
    setMotionPreference,
    toggleTheme,
    setThemePreference,
  } = useAppState();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);

  const items = useMemo<CommandItem[]>(() => {
    const go = (path: string) => {
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const doc = document as Document & {
        startViewTransition?: (cb: () => void) => void;
      };
      if (!reduce && typeof doc.startViewTransition === "function") {
        try {
          doc.startViewTransition(() => router.push(path));
          return;
        } catch {
          router.push(path);
          return;
        }
      }
      router.push(path);
    };

    const nav: CommandItem[] = [
      { id: "nav-/", group: "Halaman", label: "Dashboard (Data)", shortcut: "G D", run: () => go("/") },
      { id: "nav-/strategi", group: "Halaman", label: "Strategi (Audit & Focus)", shortcut: "G T", run: () => go("/strategi") },
      { id: "nav-/profil", group: "Halaman", label: "Profil Bisnis", run: () => go("/profil") },
      { id: "nav-/brief", group: "Halaman", label: "Brief & Kreatif", shortcut: "G B", run: () => go("/brief") },
      { id: "nav-/persetujuan", group: "Halaman", label: "Persetujuan Brief", run: () => go("/persetujuan") },
      { id: "nav-/tugas", group: "Halaman", label: "Tugas & Chat", run: () => go("/tugas") },
      { id: "nav-/caption", group: "Halaman", label: "Caption", shortcut: "G C", run: () => go("/caption") },
      { id: "nav-/penjualan", group: "Halaman", label: "CRM & Penjualan", shortcut: "G P", run: () => go("/penjualan") },
      { id: "nav-/evaluasi", group: "Halaman", label: "Tautan & Evaluasi", shortcut: "G E", run: () => go("/evaluasi") },
      { id: "nav-/finance", group: "Halaman", label: "Finance", shortcut: "G F", run: () => go("/finance") },
      { id: "nav-/meeting", group: "Halaman", label: "Meeting Tim", shortcut: "G M", run: () => go("/meeting") },
      { id: "nav-/subagent", group: "Halaman", label: "Sub-Agent", shortcut: "G S", run: () => go("/subagent") },
      { id: "nav-/pengaturan", group: "Halaman", label: "Pengaturan (RAG & Koneksi)", shortcut: "G K", run: () => go("/pengaturan") },
      { id: "nav-/riwayat", group: "Halaman", label: "Riwayat", run: () => go("/riwayat") },
      { id: "portal-/masuk", group: "Portal & Akun", label: "Halaman Masuk / Beli Paket", run: () => go("/masuk") },
      { id: "portal-/admin", group: "Portal & Akun", label: "Beranda Admin (Langganan)", shortcut: "G A", run: () => go("/admin") },
      { id: "public-/brand-contoh", group: "Portal & Akun", label: "Halaman Publik Brand Contoh (/brand-contoh)", run: () => go("/brand-contoh") },
    ];

    const bizItems: CommandItem[] = businesses.map((biz) => ({
      id: `biz-${biz.id}`,
      group: "Ganti perusahaan",
      label: biz.nama,
      hint: biz.id === activeBusinessId ? "Aktif" : biz.industri,
      run: () => switchBusiness(biz.id),
    }));

    const roles: CommandItem[] = accounts.map((acc) => ({
      id: `role-${acc.peran}`,
      group: "Ganti peran",
      label: ROLE_META[acc.peran as Role].label,
      hint: acc.peran === activeRole ? "Aktif" : undefined,
      run: () => setActiveRole(acc.peran),
    }));

    const agents: CommandItem[] = subAgents.map((agent) => ({
      id: `agent-${agent.id}`,
      group: "Ganti sub-agent",
      label: agent.nama,
      hint: agent.id === activeAgentId ? "Aktif" : undefined,
      run: () => setActiveAgentId(agent.id),
    }));

    const actions: CommandItem[] = [
      {
        id: "act-setup",
        group: "Aksi",
        label: "Setup bisnis bersama AI",
        run: () => setOnboardingOpen(true),
      },
      ...(liveApiBaseUrl
        ? [
            {
              id: "act-live-refresh",
              group: "Aksi",
              label:
                apiMode === "live"
                  ? "Sinkronkan data dari API live"
                  : "Sambungkan ke API live backend",
              run: () =>
                apiMode === "live"
                  ? void refreshLiveWorkspace()
                  : void connectLiveDemo(false),
            },
            {
              id: "act-live-new-demo",
              group: "Aksi",
              label: "Buat ruang demo live baru",
              run: () => void connectLiveDemo(true),
            },
            ...(apiMode === "live"
              ? [
                  {
                    id: "act-live-local",
                    group: "Aksi",
                    label: "Beralih ke mode contoh lokal",
                    run: () => switchToLocalDemo(),
                  },
                ]
              : []),
          ]
        : []),
      {
        id: "act-tour",
        group: "Aksi",
        label: "Mulai tutorial fitur interaktif",
        run: () => startFeatureTour(),
      },
      {
        id: "act-ai",
        group: "Aksi",
        label: "Buka atau tutup panel Asisten AI",
        shortcut: "Ctrl I",
        run: () => onToggleAi(),
      },
      {
        id: "act-theme-toggle",
        group: "Aksi",
        label:
          resolvedTheme === "dark"
            ? "Ganti ke mode terang"
            : "Ganti ke mode gelap",
        run: () => toggleTheme(),
      },
      ...(themePreference !== "system"
        ? [
            {
              id: "act-theme-system",
              group: "Aksi",
              label: "Ikuti tema sistem perangkat",
              run: () => setThemePreference("system"),
            },
          ]
        : []),
      {
        id: "act-motion-toggle",
        group: "Aksi",
        label:
          motionPreference === "reduced"
            ? "Aktifkan animasi penuh di aplikasi"
            : "Kurangi gerak (Reduced Motion)",
        run: () =>
          setMotionPreference(motionPreference === "reduced" ? "full" : "reduced"),
      },
      {
        id: "act-mvp-focus",
        group: "Aksi",
        label: mvpFocusMode
          ? "Matikan Mode Fokus MVP (tampilkan ekspansi)"
          : "Aktifkan Mode Fokus MVP (sembunyikan ekspansi)",
        run: () => toggleMvpFocusMode(),
      },
      {
        id: "act-reset",
        group: "Aksi",
        label: "Ulang data contoh",
        run: () => resetDemo(),
      },
    ];

    return [...nav, ...bizItems, ...actions, ...roles, ...agents];
  }, [
    accounts,
    apiMode,
    activeAgentId,
    activeBusinessId,
    activeRole,
    businesses,
    connectLiveDemo,
    liveApiBaseUrl,
    mvpFocusMode,
    motionPreference,
    onToggleAi,
    refreshLiveWorkspace,
    resetDemo,
    resolvedTheme,
    router,
    setActiveAgentId,
    setActiveRole,
    setMotionPreference,
    setOnboardingOpen,
    startFeatureTour,
    setThemePreference,
    subAgents,
    switchBusiness,
    switchToLocalDemo,
    themePreference,
    toggleMvpFocusMode,
    toggleTheme,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.group.toLowerCase().includes(q),
    );
  }, [items, query]);

  const safeIndex = Math.min(selectedIndex, Math.max(0, filtered.length - 1));

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (commandOpen && !dialog.open) {
      dialog.showModal();
      requestAnimationFrame(() => inputRef.current?.focus());
    } else if (!commandOpen && dialog.open) {
      dialog.close();
    }
  }, [commandOpen]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const onCancel = (event: Event) => {
      event.preventDefault();
      setCommandOpen(false);
    };
    let pressedOutside = false;
    const isOutside = (event: PointerEvent) => {
      const rect = dialog.getBoundingClientRect();
      return (
        event.clientX < rect.left ||
        event.clientX > rect.right ||
        event.clientY < rect.top ||
        event.clientY > rect.bottom
      );
    };
    const onPointerDown = (event: PointerEvent) => {
      pressedOutside = isOutside(event);
    };
    const onPointerUp = (event: PointerEvent) => {
      if (pressedOutside && isOutside(event)) {
        setCommandOpen(false);
      }
    };
    dialog.addEventListener("cancel", onCancel);
    dialog.addEventListener("pointerdown", onPointerDown);
    dialog.addEventListener("pointerup", onPointerUp);
    return () => {
      dialog.removeEventListener("cancel", onCancel);
      dialog.removeEventListener("pointerdown", onPointerDown);
      dialog.removeEventListener("pointerup", onPointerUp);
    };
  }, [setCommandOpen]);

  function runItem(item: CommandItem) {
    setCommandOpen(false);
    setQuery("");
    item.run();
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="cmd-menu-label"
      className="m-auto mt-[10svh] w-[min(540px,92dvw)] rounded-[14px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] p-0 text-[var(--fk-text-primary)] shadow-[var(--fk-shadow-float)] backdrop:bg-[var(--fk-backdrop)]"
    >
      <div className="flex items-center gap-2 border-b border-[var(--fk-border-default)] px-4 py-3">
        <label id="cmd-menu-label" htmlFor="cmd-menu-input" className="sr-only">
          Cari halaman, peran, sub-agent, atau aksi
        </label>
        <input
          ref={inputRef}
          id="cmd-menu-input"
          type="search"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setSelectedIndex(0);
          }}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown") {
              event.preventDefault();
              setSelectedIndex((prev) =>
                filtered.length ? (prev + 1) % filtered.length : 0,
              );
            } else if (event.key === "ArrowUp") {
              event.preventDefault();
              setSelectedIndex((prev) =>
                filtered.length ? (prev - 1 + filtered.length) % filtered.length : 0,
              );
            } else if (event.key === "Enter" && filtered[safeIndex]) {
              event.preventDefault();
              runItem(filtered[safeIndex]);
            }
          }}
          placeholder="Cari halaman, peran, atau aksi..."
          className="min-h-[40px] min-w-0 flex-1 bg-transparent text-sm text-[var(--fk-text-primary)] outline-none placeholder:text-[var(--fk-text-secondary)]"
        />
        <button
          type="button"
          onClick={() => setCommandOpen(false)}
          aria-label="Tutup pencarian cepat"
          className="fk-hit-slop inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] text-[var(--fk-text-secondary)] hover:bg-[var(--fk-bg-subtle)] hover:text-[var(--fk-text-primary)]"
        >
          <IconClose className="h-4 w-4" />
        </button>
      </div>

      <div className="fk-scroll max-h-[54svh] overflow-y-auto p-2">
        {filtered.length === 0 ? (
          <p className="px-3 py-6 text-center text-sm text-[var(--fk-text-secondary)]">
            Tidak ada perintah yang cocok dengan &ldquo;{query}&rdquo;.
          </p>
        ) : (
          <ul role="listbox" aria-label="Daftar perintah">
            {filtered.map((item, idx) => {
              const prevGroup = filtered[idx - 1]?.group;
              const isSelected = idx === safeIndex;
              return (
                <li key={item.id}>
                  {item.group !== prevGroup ? (
                    <p className="px-3 pb-1 pt-2.5 text-xs font-semibold text-[var(--fk-text-secondary)]">
                      {item.group}
                    </p>
                  ) : null}
                  <button
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onMouseEnter={() => setSelectedIndex(idx)}
                    onClick={() => runItem(item)}
                    className={`fk-interactive flex min-h-[44px] w-full items-center justify-between gap-3 rounded-[10px] px-3 text-left text-sm ${
                      isSelected
                        ? "bg-[var(--fk-bg-subtle)] font-semibold text-[var(--fk-text-primary)]"
                        : "text-[var(--fk-text-primary)] hover:bg-[var(--fk-bg-secondary)]"
                    }`}
                  >
                    <span className="truncate">{item.label}</span>
                    <span className="flex shrink-0 items-center gap-2">
                      {item.hint ? (
                        <span className="text-xs font-medium text-[var(--fk-green-text)]">
                          {item.hint}
                        </span>
                      ) : null}
                      {item.shortcut ? (
                        <kbd className="font-numeric rounded-[6px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--fk-text-secondary)]">
                          {item.shortcut}
                        </kbd>
                      ) : null}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="flex items-center justify-between border-t border-[var(--fk-border-default)] px-4 py-2 text-xs text-[var(--fk-text-secondary)]">
        <span>Panah atas/bawah untuk memilih, Enter untuk membuka</span>
        <kbd className="font-numeric rounded-[6px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] px-1.5 py-0.5 text-[11px]">
          Esc
        </kbd>
      </div>
    </dialog>
  );
}
