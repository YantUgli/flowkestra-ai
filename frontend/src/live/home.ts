import { formatRupiah, getQueueItemPath } from "./forms.ts";
import { formatNumber } from "./labels.ts";
import {
  isQuestionAnswered,
  isSetupPending,
  SETUP_QUESTIONS,
} from "./setup.ts";
import type {
  CampaignSummary,
  EvaluationResponse,
  LiveRole,
  ProfileResponse,
  QueueItem,
  ResultMetric,
  StageCard,
} from "./types.ts";

export interface Turn {
  id: string;
  title: string;
  detail: string;
  action: string;
  path: string;
}

export type CampaignMaps = Record<string, StageCard[] | undefined>;

export interface BuildTurnsInput {
  workspaceId: string;
  role: LiveRole;
  queue: QueueItem[];
  campaigns: CampaignSummary[];
  maps: CampaignMaps;
  setupPending?: boolean;
}

export interface ResultsSummary {
  headline: string;
  lines: string[];
}

export interface SetupProgress {
  visible: boolean;
  done: number;
  total: 2;
  answered: number;
  next: "mulai" | "lanjut" | "campaign";
}

const METRIC_ORDER: Record<ResultMetric, number> = {
  order: 0,
  klik_wa: 1,
  reach: 2,
};

const METRIC_UNITS: Record<ResultMetric, string> = {
  order: "order",
  klik_wa: "klik WhatsApp",
  reach: "orang melihat",
};

export function buildTurns({
  workspaceId,
  role,
  queue,
  campaigns,
  maps,
  setupPending = false,
}: BuildTurnsInput): Turn[] {
  const turns: Turn[] = [];

  if (role === "owner") {
    const briefTurns: Turn[] = [];
    const profileTurns: Turn[] = [];
    for (const item of queue) {
      if (item.jenis === "brief") {
        briefTurns.push({
          id: `queue-${item.jenis}-${item.id}`,
          title: item.judul,
          detail: item.alasan,
          action: "Periksa dan putuskan",
          path: `/w/${workspaceId}/live/persetujuan`,
        });
      } else if (item.jenis === "profil" && !setupPending) {
        profileTurns.push({
          id: `queue-${item.jenis}-${item.id}`,
          title: item.judul,
          detail: item.alasan,
          action: "Periksa profil",
          path: `/w/${workspaceId}/live/profil`,
        });
      }
    }
    // Without tasks nobody can continue, and only the Owner sees why.
    const unsharedTurns = campaigns
      .filter(
        (campaign) =>
          campaign.brief_terakhir?.status === "disetujui" &&
          maps[campaign.id]?.every((stage) => stage.tugas.length === 0),
      )
      .map((campaign) => ({
        id: `unshared-${campaign.id}`,
        title: campaign.nama,
        detail: "Brief sudah disetujui, tetapi tugasnya belum dibagi.",
        action: "Bagi tugas",
        path: `/w/${workspaceId}/live/campaign/${campaign.id}?tab=peta`,
      }));
    return [...briefTurns, ...unsharedTurns, ...profileTurns];
  }

  if (role === "kreatif") {
    for (const item of queue) {
      if (item.jenis !== "brief") continue;
      const path = getQueueItemPath(workspaceId, item);
      if (!path) continue;
      turns.push({
        id: `queue-${item.jenis}-${item.id}`,
        title: item.judul,
        detail: item.alasan,
        action: "Perbaiki brief",
        path,
      });
    }
    for (const campaign of campaigns) {
      if (
        campaign.brief_terakhir === null ||
        campaign.brief_terakhir.status === "draf"
      ) {
        turns.push({
          id: `draft-${campaign.id}`,
          title: campaign.nama,
          detail: "Brief belum diajukan ke Owner.",
          action: "Lanjutkan",
          path: `/w/${workspaceId}/live/campaign/${campaign.id}`,
        });
      }
    }
    return turns;
  }

  for (const item of queue) {
    const action =
      item.status === "ditahan"
        ? "Perbaiki"
        : item.status === "lolos"
          ? "Periksa"
          : null;
    if (!action) continue;
    const path = getQueueItemPath(workspaceId, item);
    if (!path) continue;
    turns.push({
      id: `queue-${item.jenis}-${item.id}`,
      title: item.judul,
      detail: item.alasan,
      action,
      path,
    });
  }

  const tab = role === "marketing" ? "konten" : "pelanggan";
  for (const campaign of campaigns) {
    const stages = maps[campaign.id];
    if (!stages) continue;
    for (const stage of stages) {
      for (const task of stage.tugas) {
        if (task.peran !== role || task.status !== "belum") continue;
        turns.push({
          id: `task-${task.id}`,
          title: task.judul,
          detail: `Campaign ${campaign.nama}`,
          action: "Kerjakan",
          path: `/w/${workspaceId}/live/campaign/${campaign.id}?tab=${tab}`,
        });
      }
    }
  }

  return turns;
}

export function describeHolder(
  campaign: CampaignSummary,
  map: StageCard[] | undefined,
): string {
  const status = campaign.brief_terakhir?.status ?? "draf";
  switch (status) {
    case "draf":
      return "Kreatif sedang menyusun brief.";
    case "menunggu":
      return "Menunggu keputusan Owner.";
    case "perlu_revisi":
      return "Kreatif sedang memperbaiki brief.";
    case "ditolak":
      return "Brief ditolak Owner.";
    case "disetujui":
    case "digantikan": {
      if (map === undefined) {
        return "Brief sudah disetujui.";
      }
      const tasks = map.flatMap((stage) => stage.tugas);
      if (tasks.length === 0) {
        return "Brief disetujui, tugasnya belum dibagi.";
      }
      const openTasks = tasks.filter((task) => task.status === "belum");
      if (openTasks.length === 0) {
        return "Semua tugas selesai.";
      }
      const hasMarketing = openTasks.some((task) => task.peran === "marketing");
      const hasSales = openTasks.some((task) => task.peran === "sales");
      const rolesText =
        hasMarketing && hasSales
          ? "Marketing dan Sales"
          : hasMarketing
            ? "Marketing"
            : "Sales";
      return `Dikerjakan ${rolesText}, sisa ${openTasks.length} tugas.`;
    }
  }
}

export function describeResults(evaluation: EvaluationResponse): ResultsSummary {
  const measured = evaluation.tahap
    .filter((stage) => stage.hasil !== null)
    .sort((a, b) => METRIC_ORDER[a.ukuran] - METRIC_ORDER[b.ukuran]);

  if (measured.length === 0) {
    return {
      headline: "Belum ada angka.",
      lines: ["Hasil muncul setelah order dan jumlah orang yang melihat diimpor."],
    };
  }

  const lines = measured.map((stage) => {
    const suffix =
      stage.status === "tercapai"
        ? " Target tercapai."
        : stage.status === "tidak_tercapai"
          ? " Target tidak tercapai."
          : "";
    return `${formatNumber(stage.hasil)} dari target ${formatNumber(stage.target)} ${METRIC_UNITS[stage.ukuran]}.${suffix}`;
  });

  if (!evaluation.selesai) {
    lines.push("Campaign belum selesai, jadi angkanya masih bisa berubah.");
  }

  return {
    headline: `Penjualan dari kode promo: ${formatRupiah(evaluation.omzet)}.`,
    lines,
  };
}

export function setupProgress(
  profile: ProfileResponse | null,
  campaignCount: number,
): SetupProgress {
  const stepOneDone = !isSetupPending(profile);
  const stepTwoDone = campaignCount > 0;
  const done = (stepOneDone ? 1 : 0) + (stepTwoDone ? 1 : 0);
  const answered = profile
    ? SETUP_QUESTIONS.filter((question) =>
        isQuestionAnswered(question, profile.isi),
      ).length
    : 0;
  const next = !profile ? "mulai" : !stepOneDone ? "lanjut" : "campaign";

  return {
    visible: !(stepOneDone && stepTwoDone),
    done,
    total: 2,
    answered,
    next,
  };
}

export function greeting(hour: number, name: string): string {
  const base =
    hour < 11
      ? "Selamat pagi"
      : hour < 15
        ? "Selamat siang"
        : hour < 18
          ? "Selamat sore"
          : "Selamat malam";
  const cleaned = name.trim();
  return cleaned ? `${base}, ${cleaned}` : base;
}
