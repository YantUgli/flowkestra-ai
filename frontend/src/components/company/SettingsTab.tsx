"use client";

import React, { useEffect, useState } from "react";
import {
  api,
  ApiError,
  type UserSettings,
  type WorkspaceSettings,
  type WorkspaceSummary,
} from "@/lib/api";
import { useAuth } from "@/components/AuthProvider";

const MODULE_LABELS: Record<string, string> = {
  marketing: "Marketing",
  creativeSocial: "Creative & Social",
  salesOps: "Sales & Ops",
};

export function SettingsTab({
  workspace,
  isOwner,
  isAdmin,
  onWorkspaceUpdated,
}: {
  workspace: WorkspaceSummary;
  isOwner: boolean;
  isAdmin: boolean;
  onWorkspaceUpdated: (next: WorkspaceSummary) => void;
}) {
  const { refreshWorkspaces } = useAuth();

  const [wsSettings, setWsSettings] = useState<WorkspaceSettings | null>(null);
  const [userSettings, setUserSettings] = useState<UserSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [name, setName] = useState(workspace.name);
  const [industry, setIndustry] = useState(workspace.industry || "");
  const [customerType, setCustomerType] = useState<"b2c" | "b2b" | "both">(workspace.customer_type);
  const [defaultModel, setDefaultModel] = useState<"lite" | "pro">("lite");
  const [savingWs, setSavingWs] = useState(false);

  const [displayName, setDisplayName] = useState("");
  const [density, setDensity] = useState<"comfortable" | "compact">("comfortable");
  const [adaptPersonal, setAdaptPersonal] = useState(true);
  const [savingUser, setSavingUser] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([api.workspaces.getSettings(workspace.id), api.auth.getSettings()])
      .then(([wsSet, usrSet]) => {
        if (!active) return;
        setWsSettings(wsSet);
        setDefaultModel(wsSet.default_model);
        setUserSettings(usrSet);
        setDisplayName(usrSet.display_name);
        setDensity(usrSet.density);
        setAdaptPersonal(usrSet.adapt_to_personal_style);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof ApiError ? err.message : "Gagal memuat pengaturan.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [workspace.id]);

  const handleSaveWorkspace = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setSavingWs(true);
    try {
      const updatedWs = await api.workspaces.update(workspace.id, {
        ...(isOwner ? { name: name.trim() } : {}),
        industry: industry.trim(),
        customer_type: customerType,
      });
      const updatedSettings = await api.workspaces.updateSettings(workspace.id, {
        default_model: defaultModel,
      });
      setWsSettings(updatedSettings);
      onWorkspaceUpdated(updatedWs);
      await refreshWorkspaces();
      setNotice("Pengaturan workspace disimpan.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal menyimpan pengaturan workspace.");
    } finally {
      setSavingWs(false);
    }
  };

  const handlePreset = async (presetKey: "strategy_content" | "all") => {
    setError(null);
    setNotice(null);
    try {
      const updated = await api.workspaces.applyPreset(workspace.id, presetKey);
      setWsSettings(updated);
      setNotice(
        presetKey === "strategy_content"
          ? "Preset Strategy & Content diterapkan."
          : "Preset Show All diterapkan.",
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal menerapkan preset.");
    }
  };

  const handleToggleModule = async (moduleKey: string, enabled: boolean) => {
    setError(null);
    try {
      const updated = await api.workspaces.toggleModule(workspace.id, moduleKey, enabled);
      setWsSettings(updated);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal mengubah status modul.");
    }
  };

  const handleToggleTab = async (moduleKey: string, tabKey: string, enabled: boolean) => {
    setError(null);
    try {
      const updated = await api.workspaces.toggleTab(workspace.id, moduleKey, tabKey, enabled);
      setWsSettings(updated);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal mengubah status tab.");
    }
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setSavingUser(true);
    try {
      const updated = await api.auth.updateSettings({
        display_name: displayName.trim(),
        density,
        adapt_to_personal_style: adaptPersonal,
      });
      setUserSettings(updated);
      setNotice("Preferensi akun Anda diperbarui.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal menyimpan preferensi akun.");
    } finally {
      setSavingUser(false);
    }
  };

  return (
    <div className="space-y-6">
      {error && (
        <p role="alert" className="fk-alert fk-alert-error">
          {error}
        </p>
      )}
      {notice && <p className="fk-alert fk-alert-success">{notice}</p>}
      {loading && <p className="text-sm text-[var(--text-muted)]">Memuat pengaturan...</p>}

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="fk-panel space-y-4 p-5">
          <h2 className="text-lg font-semibold">Profil Workspace</h2>
          <form onSubmit={handleSaveWorkspace} className="space-y-3">
            <div className="space-y-1">
              <label htmlFor="set-ws-name" className="block text-sm font-medium">
                Nama workspace
              </label>
              <input
                id="set-ws-name"
                className="fk-input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                disabled={!isOwner}
                required
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="set-ws-ind" className="block text-sm font-medium">
                Industri
              </label>
              <input
                id="set-ws-ind"
                className="fk-input"
                placeholder="Kuliner, Fashion, SaaS, dll."
                value={industry}
                onChange={(e) => setIndustry(e.target.value)}
                disabled={!isAdmin}
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label htmlFor="set-ws-type" className="block text-xs font-semibold text-[var(--text-subtle)]">
                  Tipe pelanggan
                </label>
                <select
                  id="set-ws-type"
                  className="fk-select text-sm"
                  value={customerType}
                  onChange={(e) => setCustomerType(e.target.value as "b2c" | "b2b" | "both")}
                  disabled={!isAdmin}
                >
                  <option value="b2c">B2C</option>
                  <option value="b2b">B2B</option>
                  <option value="both">B2C & B2B</option>
                </select>
              </div>
              <div className="space-y-1">
                <label htmlFor="set-ws-model" className="block text-xs font-semibold text-[var(--text-subtle)]">
                  Model default AI
                </label>
                <select
                  id="set-ws-model"
                  className="fk-select text-sm"
                  value={defaultModel}
                  onChange={(e) => setDefaultModel(e.target.value as "lite" | "pro")}
                  disabled={!isAdmin}
                >
                  <option value="lite">lite</option>
                  <option value="pro">pro</option>
                </select>
              </div>
            </div>
            <button type="submit" disabled={!isAdmin || savingWs} className="fk-btn fk-btn-primary">
              {savingWs ? "Menyimpan..." : "Simpan Workspace"}
            </button>
          </form>
        </section>

        <section className="fk-panel space-y-4 p-5">
          <h2 className="text-lg font-semibold">Preferensi Akun Anda</h2>
          {userSettings && (
            <form onSubmit={handleSaveUser} className="space-y-3">
              <div className="space-y-1">
                <label htmlFor="set-user-name" className="block text-sm font-medium">
                  Nama tampilan
                </label>
                <input
                  id="set-user-name"
                  className="fk-input"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="set-user-density" className="block text-xs font-semibold text-[var(--text-subtle)]">
                  Kepadatan tampilan
                </label>
                <select
                  id="set-user-density"
                  className="fk-select text-sm"
                  value={density}
                  onChange={(e) => setDensity(e.target.value as "comfortable" | "compact")}
                >
                  <option value="comfortable">comfortable</option>
                  <option value="compact">compact</option>
                </select>
              </div>
              <label htmlFor="set-user-style" className="flex items-center gap-2 text-sm text-[var(--text)]">
                <input
                  id="set-user-style"
                  type="checkbox"
                  checked={adaptPersonal}
                  onChange={(e) => setAdaptPersonal(e.target.checked)}
                  className="h-4 w-4"
                />
                <span>Adaptasi respons ke preferensi memori pribadi</span>
              </label>
              <button type="submit" disabled={savingUser} className="fk-btn fk-btn-secondary">
                {savingUser ? "Menyimpan..." : "Simpan Preferensi"}
              </button>
            </form>
          )}
        </section>
      </div>

      {wsSettings && (
        <section className="fk-panel space-y-4 p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-lg font-semibold">Modul & Preset Workspace</h2>
              <p className="text-sm text-[var(--text-muted)]">
                Atur modul dan sub-tab yang aktif untuk fase lanjutan.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={!isAdmin}
                onClick={() => void handlePreset("strategy_content")}
                className={`fk-btn fk-btn-sm ${
                  wsSettings.active_presets?.strategy_content
                    ? "fk-btn-primary"
                    : "fk-btn-secondary"
                }`}
              >
                Strategy & Content
              </button>
              <button
                type="button"
                disabled={!isAdmin}
                onClick={() => void handlePreset("all")}
                className={`fk-btn fk-btn-sm ${
                  wsSettings.active_presets?.all ? "fk-btn-primary" : "fk-btn-secondary"
                }`}
              >
                Show All
              </button>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            {Object.entries(wsSettings.module_catalog).map(([moduleKey, tabs]) => {
              const modEnabled = Boolean(wsSettings.enabled_modules[moduleKey]);
              return (
                <div key={moduleKey} className="fk-panel-subtle space-y-3 p-4">
                  <label className="flex items-center justify-between gap-2 text-sm font-semibold">
                    <span>{MODULE_LABELS[moduleKey] || moduleKey}</span>
                    <input
                      type="checkbox"
                      checked={modEnabled}
                      disabled={!isAdmin}
                      onChange={(e) => void handleToggleModule(moduleKey, e.target.checked)}
                      className="h-4 w-4"
                    />
                  </label>
                  <ul className="space-y-1.5 border-t border-[var(--border)] pt-2">
                    {tabs.map((tab) => {
                      const tabEnabled =
                        wsSettings.enabled_tabs?.[moduleKey]?.[tab.key] !== false;
                      return (
                        <li key={tab.key}>
                          <label className="flex items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
                            <span>{tab.label}</span>
                            <input
                              type="checkbox"
                              checked={tabEnabled}
                              disabled={!isAdmin}
                              onChange={(e) =>
                                void handleToggleTab(moduleKey, tab.key, e.target.checked)
                              }
                              className="h-3.5 w-3.5"
                            />
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
