"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  api,
  ApiError,
  type WorkspaceInvite,
  type WorkspaceMember,
} from "@/lib/api";

export function MembersTab({
  workspaceId,
  isOwner,
  isAdmin,
}: {
  workspaceId: string;
  isOwner: boolean;
  isAdmin: boolean;
}) {
  const [members, setMembers] = useState<WorkspaceMember[]>([]);
  const [myUserId, setMyUserId] = useState("");
  const [invites, setInvites] = useState<WorkspaceInvite[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [emailInput, setEmailInput] = useState("");
  const [emailRole, setEmailRole] = useState<"admin" | "member" | "viewer">("member");
  const [addBusy, setAddBusy] = useState(false);

  const [inviteRole, setInviteRole] = useState<"admin" | "member" | "viewer">("member");
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteBusy, setInviteBusy] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const m = await api.members.list(workspaceId);
      setMembers(m.members);
      setMyUserId(m.my_user_id);
      if (isAdmin) {
        const inv = await api.members.listInvites(workspaceId);
        setInvites(inv);
      } else {
        setInvites([]);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal memuat anggota workspace.");
    } finally {
      setLoading(false);
    }
  }, [workspaceId, isAdmin]);

  useEffect(() => {
    let active = true;
    api.members
      .list(workspaceId)
      .then(async (m) => {
        if (!active) return;
        setMembers(m.members);
        setMyUserId(m.my_user_id);
        if (isAdmin) {
          const inv = await api.members.listInvites(workspaceId);
          if (active) setInvites(inv);
        } else {
          setInvites([]);
        }
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof ApiError ? err.message : "Gagal memuat anggota workspace.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [workspaceId, isAdmin]);

  const handleAddByEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (!emailInput.trim()) return;
    setAddBusy(true);
    try {
      const res = await api.members.addByEmail(workspaceId, {
        email: emailInput.trim(),
        role: emailRole,
      });
      setEmailInput("");
      if (res.status === "added") {
        setNotice(`${res.name || res.email} ditambahkan ke workspace.`);
      } else if (res.status === "already_member") {
        setNotice(`${res.email} sudah menjadi anggota workspace.`);
      } else {
        setNotice(`Akun belum terdaftar. Tautan undangan dibuat untuk ${res.email}.`);
      }
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal menambahkan anggota.");
    } finally {
      setAddBusy(false);
    }
  };

  const handleCreateInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setInviteBusy(true);
    try {
      const inv = await api.members.createInvite(workspaceId, {
        role: inviteRole,
        email: inviteEmail.trim() || undefined,
      });
      setInviteEmail("");
      setInvites((prev) => [inv, ...prev]);
      setNotice("Tautan undangan baru dibuat.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal membuat tautan undangan.");
    } finally {
      setInviteBusy(false);
    }
  };

  const handleCopyInvite = async (token: string) => {
    const url = `${window.location.origin}/invite/${token}`;
    try {
      await navigator.clipboard.writeText(url);
      setNotice(`Tautan disalin: ${url}`);
    } catch {
      setNotice(`Salin manual tautan ini: ${url}`);
    }
  };

  const handleRevoke = async (id: string) => {
    try {
      await api.members.revokeInvite(id);
      setInvites((prev) => prev.filter((i) => i.id !== id));
      setNotice("Undangan dicabut.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal mencabut undangan.");
    }
  };

  const handleRoleChange = async (memberUserId: string, role: "admin" | "member" | "viewer") => {
    setError(null);
    setNotice(null);
    try {
      await api.members.updateRole(workspaceId, memberUserId, role);
      setMembers((prev) =>
        prev.map((m) => (m.user_id === memberUserId ? { ...m, role } : m)),
      );
      setNotice("Peran anggota diperbarui.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal mengubah peran anggota.");
    }
  };

  const handleRemove = async (memberUserId: string) => {
    setError(null);
    setNotice(null);
    try {
      await api.members.remove(workspaceId, memberUserId);
      setMembers((prev) => prev.filter((m) => m.user_id !== memberUserId));
      setNotice("Anggota dikeluarkan dari workspace.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal menghapus anggota.");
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

      <section className="fk-panel space-y-3 p-5">
        <h2 className="text-lg font-semibold">Anggota Workspace ({members.length})</h2>
        {loading ? (
          <p className="text-sm text-[var(--text-muted)]">Memuat anggota...</p>
        ) : (
          <div className="fk-table-wrap">
            <table className="fk-table">
              <thead>
                <tr>
                  <th>Nama</th>
                  <th>Email</th>
                  <th>Peran</th>
                  {(isOwner || isAdmin) && <th className="text-right">Aksi</th>}
                </tr>
              </thead>
              <tbody>
                {members.map((m) => (
                  <tr key={m.membership_id}>
                    <td className="font-semibold text-[var(--text)]">
                      {m.name}
                      {m.user_id === myUserId && (
                        <span className="ml-2 fk-badge fk-badge-accent">Anda</span>
                      )}
                    </td>
                    <td className="text-[var(--text-muted)]">{m.email}</td>
                    <td>
                      {isOwner && m.role !== "owner" ? (
                        <select
                          aria-label={`Ubah peran ${m.name}`}
                          className="fk-select w-auto min-w-[120px] py-1 text-sm"
                          value={m.role}
                          onChange={(e) =>
                            void handleRoleChange(
                              m.user_id,
                              e.target.value as "admin" | "member" | "viewer",
                            )
                          }
                        >
                          <option value="admin">admin</option>
                          <option value="member">member</option>
                          <option value="viewer">viewer</option>
                        </select>
                      ) : (
                        <span className="fk-badge">{m.role}</span>
                      )}
                    </td>
                    {(isOwner || isAdmin) && (
                      <td className="text-right">
                        {m.role !== "owner" && m.user_id !== myUserId && (isOwner || m.role !== "admin") && (
                          <button
                            type="button"
                            onClick={() => void handleRemove(m.user_id)}
                            className="fk-btn fk-btn-danger fk-btn-sm"
                          >
                            Keluarkan
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {isAdmin && (
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="fk-panel space-y-4 p-5">
            <div>
              <h2 className="text-lg font-semibold">Tambah via Email</h2>
              <p className="text-sm text-[var(--text-muted)]">
                Menambahkan akun yang sudah terdaftar atau otomatis membuat tautan undangan.
              </p>
            </div>
            <form onSubmit={handleAddByEmail} className="space-y-3">
              <div className="space-y-1">
                <label htmlFor="add-member-email" className="block text-sm font-medium">
                  Email anggota
                </label>
                <input
                  id="add-member-email"
                  type="email"
                  className="fk-input"
                  placeholder="rekan@perusahaan.com"
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  required
                />
              </div>
              <div className="flex flex-wrap items-end gap-3">
                <div className="min-w-[140px] flex-1 space-y-1">
                  <label htmlFor="add-member-role" className="block text-xs font-semibold text-[var(--text-subtle)]">
                    Peran
                  </label>
                  <select
                    id="add-member-role"
                    className="fk-select text-sm"
                    value={emailRole}
                    onChange={(e) =>
                      setEmailRole(e.target.value as "admin" | "member" | "viewer")
                    }
                  >
                    {isOwner && <option value="admin">admin</option>}
                    <option value="member">member</option>
                    <option value="viewer">viewer</option>
                  </select>
                </div>
                <button type="submit" disabled={addBusy} className="fk-btn fk-btn-primary">
                  {addBusy ? "Menambah..." : "Tambahkan"}
                </button>
              </div>
            </form>
          </section>

          <section className="fk-panel space-y-4 p-5">
            <div>
              <h2 className="text-lg font-semibold">Buat Tautan Undangan</h2>
              <p className="text-sm text-[var(--text-muted)]">
                Opsional kunci undangan ke satu alamat email tertentu.
              </p>
            </div>
            <form onSubmit={handleCreateInvite} className="space-y-3">
              <div className="space-y-1">
                <label htmlFor="invite-email" className="block text-sm font-medium">
                  Batasi email (opsional)
                </label>
                <input
                  id="invite-email"
                  type="email"
                  className="fk-input"
                  placeholder="Kosongkan untuk tautan umum"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                />
              </div>
              <div className="flex flex-wrap items-end gap-3">
                <div className="min-w-[140px] flex-1 space-y-1">
                  <label htmlFor="invite-role" className="block text-xs font-semibold text-[var(--text-subtle)]">
                    Peran undangan
                  </label>
                  <select
                    id="invite-role"
                    className="fk-select text-sm"
                    value={inviteRole}
                    onChange={(e) =>
                      setInviteRole(e.target.value as "admin" | "member" | "viewer")
                    }
                  >
                    {isOwner && <option value="admin">admin</option>}
                    <option value="member">member</option>
                    <option value="viewer">viewer</option>
                  </select>
                </div>
                <button type="submit" disabled={inviteBusy} className="fk-btn fk-btn-secondary">
                  {inviteBusy ? "Membuat..." : "Buat Tautan"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {isAdmin && (
        <section className="fk-panel space-y-3 p-5">
          <h2 className="text-lg font-semibold">Undangan Aktif ({invites.length})</h2>
          {invites.length === 0 ? (
            <p className="text-sm text-[var(--text-muted)]">Belum ada tautan undangan aktif.</p>
          ) : (
            <ul className="divide-y divide-[var(--border)]">
              {invites.map((inv) => (
                <li key={inv.id} className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="fk-badge fk-badge-accent">{inv.role}</span>
                      {inv.email && <span className="text-sm text-[var(--text)]">{inv.email}</span>}
                      {inv.expired && <span className="fk-badge fk-badge-danger">Kedaluwarsa</span>}
                    </div>
                    <p className="truncate font-mono text-xs text-[var(--text-subtle)]">
                      /invite/{inv.token}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-2">
                    <a
                      href={`/invite/${inv.token}`}
                      className="fk-btn fk-btn-secondary fk-btn-sm"
                    >
                      Buka
                    </a>
                    <button
                      type="button"
                      onClick={() => void handleCopyInvite(inv.token)}
                      className="fk-btn fk-btn-secondary fk-btn-sm"
                    >
                      Salin tautan
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleRevoke(inv.id)}
                      className="fk-btn fk-btn-danger fk-btn-sm"
                    >
                      Cabut
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
