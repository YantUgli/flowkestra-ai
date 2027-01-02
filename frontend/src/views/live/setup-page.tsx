import { useEffect, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { getErrorMessage } from "@/live/forms.ts";
import { liveClient } from "@/live/session.ts";
import {
  markSetupOpened,
  parseSetupScreen,
  resumeScreen,
  SETUP_QUESTIONS,
  type SetupScreen,
} from "@/live/setup.ts";
import type { LiveSession, ProfileResponse } from "@/live/types.ts";
import { useLiveResource, useLiveSession } from "@/live/use-live.ts";
import { RoleNotice } from "./components/campaign-shared.tsx";
import {
  LiveErrorState,
  LiveLoadingBlock,
  LiveNoSessionState,
  LivePageShell,
} from "./components/live-page-shell.tsx";
import { SetupCampaignStep } from "./components/setup-campaign-step.tsx";
import { SetupQuestionStep } from "./components/setup-question-step.tsx";
import { SetupSummaryStep } from "./components/setup-summary-step.tsx";
import { SetupWebStep } from "./components/setup-web-step.tsx";

function LiveSetupContent({
  workspaceId,
  session,
}: {
  workspaceId: string;
  session: LiveSession;
}) {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [profileRev, setProfileRev] = useState(0);

  useEffect(() => {
    markSetupOpened(workspaceId);
  }, [workspaceId]);

  const profileResource = useLiveResource<ProfileResponse | null>(
    () => liveClient().getProfile(),
    [session.perusahaan.id, session.peran],
  );
  const phoneResource = useLiveResource<string | null>(
    () =>
      liveClient()
        .getMyPhone(workspaceId)
        .catch(() => null),
    [workspaceId, session.perusahaan.id, session.peran],
  );

  if (profileResource.loading && !profileResource.error) {
    return <LiveLoadingBlock rows={3} />;
  }

  if (profileResource.error) {
    return (
      <LiveErrorState
        message={getErrorMessage(profileResource.error)}
        onRetry={profileResource.reload}
      />
    );
  }

  const profile = profileResource.data;
  const requested = parseSetupScreen(searchParams.get("langkah"));
  const fromSummary = searchParams.get("dari") === "ringkasan";

  let screen: SetupScreen = requested ?? resumeScreen(profile);
  if (screen === "campaign" && profile?.status !== "dikonfirmasi") {
    screen = resumeScreen(profile);
  }

  const goTo = (next: SetupScreen, options?: { fromSummary?: boolean }) => {
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set("langkah", next);
    if (options?.fromSummary) {
      nextParams.set("dari", "ringkasan");
    } else {
      nextParams.delete("dari");
    }
    setSearchParams(nextParams);
  };

  const leave = () => navigate(`/w/${workspaceId}`);

  const hasCreativeAccount = session.akun.some(
    (account) => account.peran === "kreatif",
  );
  const screenKey = `${screen}:${profile?.id ?? "none"}:${profile?.versi ?? 0}:${profile?.status ?? "none"}:${profileRev}`;

  if (screen === "web") {
    return (
      <SetupWebStep
        key={screenKey}
        initialUrl={profile?.isi.url_halaman ?? ""}
        onExtracted={async () => {
          try {
            const fresh = await liveClient().getProfile();
            profileResource.setData(fresh);
            setProfileRev((rev) => rev + 1);
          } catch {
            profileResource.reload();
          }
          goTo("usaha");
        }}
        onSkip={() => goTo("usaha")}
        onPostpone={leave}
      />
    );
  }

  if (screen === "ringkasan") {
    return (
      <SetupSummaryStep
        key={screenKey}
        profile={profile}
        onEdit={(question) => goTo(question, { fromSummary: true })}
        onPostpone={leave}
        onConfirmed={(confirmed) => {
          profileResource.setData(confirmed);
          setProfileRev((rev) => rev + 1);
          goTo("campaign");
        }}
      />
    );
  }

  if (screen === "campaign") {
    return (
      <SetupCampaignStep
        key={screenKey}
        workspaceId={workspaceId}
        hasCreativeAccount={hasCreativeAccount}
      />
    );
  }

  const questionIndex = SETUP_QUESTIONS.indexOf(screen);
  const nextScreen: SetupScreen =
    questionIndex < SETUP_QUESTIONS.length - 1
      ? SETUP_QUESTIONS[questionIndex + 1]!
      : "ringkasan";
  const prevScreen: SetupScreen =
    questionIndex > 0 ? SETUP_QUESTIONS[questionIndex - 1]! : "web";

  return (
    <SetupQuestionStep
      key={screenKey}
      question={screen}
      profile={profile}
      companyName={session.perusahaan.nama}
      defaultPhone={phoneResource.data ?? ""}
      fromSummary={fromSummary}
      onSaved={(nextProfile) => {
        if (nextProfile !== profile) {
          profileResource.setData(nextProfile);
          setProfileRev((rev) => rev + 1);
        }
        goTo(fromSummary ? "ringkasan" : nextScreen);
      }}
      onBack={() => goTo(fromSummary ? "ringkasan" : prevScreen)}
      onPostpone={leave}
    />
  );
}

export default function LiveSetupPage() {
  const { workspaceId = "" } = useParams();
  const session = useLiveSession();
  const validSession =
    session && workspaceId && session.perusahaan.id === workspaceId
      ? session
      : null;

  return (
    <LivePageShell
      breadcrumbs={[
        {
          label: validSession?.perusahaan.nama ?? "Ruang Demo",
          to: workspaceId ? `/w/${workspaceId}` : undefined,
        },
        { label: "Persiapan" },
      ]}
      role={validSession?.peran}
    >
      <div className="mx-auto w-full max-w-xl">
        {!validSession ? (
          <LiveNoSessionState />
        ) : validSession.peran !== "owner" ? (
          <RoleNotice>Persiapan usaha hanya bisa diisi Owner.</RoleNotice>
        ) : (
          <LiveSetupContent
            key={`${validSession.perusahaan.id}:${validSession.peran}`}
            workspaceId={workspaceId}
            session={validSession}
          />
        )}
      </div>
    </LivePageShell>
  );
}
