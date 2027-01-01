import { useCallback, useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import type { LoungePlaybackStatus } from "../../_lib/use-lounge-music.ts";

const RESUME_STORAGE_KEY = "lounge:youtube-resume";

type ResumeState = {
  playlistId: string;
  index: number;
  seconds: number;
};

function readResumeState(playlistId: string): ResumeState | null {
  try {
    const raw = window.localStorage.getItem(RESUME_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ResumeState>;
    if (
      parsed.playlistId === playlistId &&
      typeof parsed.index === "number" &&
      parsed.index >= 0 &&
      typeof parsed.seconds === "number" &&
      parsed.seconds >= 0
    ) {
      return {
        playlistId,
        index: Math.floor(parsed.index),
        seconds: Math.floor(parsed.seconds),
      };
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function writeResumeState(state: ResumeState) {
  try {
    window.localStorage.setItem(RESUME_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage errors
  }
}

type YTPlayerInstance = {
  playVideo: () => void;
  pauseVideo: () => void;
  nextVideo?: () => void;
  previousVideo?: () => void;
  setVolume: (volume: number) => void;
  setLoop: (loop: boolean) => void;
  setShuffle: (shufflePlaylist: boolean) => void;
  unMute: () => void;
  loadPlaylist: (opts: {
    list: string;
    listType: "playlist";
    index?: number;
    startSeconds?: number;
  }) => void;
  cuePlaylist: (opts: {
    list: string;
    listType: "playlist";
    index?: number;
    startSeconds?: number;
  }) => void;
  getCurrentTime?: () => number;
  getPlaylistIndex?: () => number;
  getPlayerState?: () => number;
  getIframe?: () => HTMLIFrameElement;
  getVideoData?: () => { title?: string; author?: string; video_id?: string };
  destroy: () => void;
};

type YTNamespace = {
  Player: new (
    el: HTMLElement | string,
    opts: {
      height?: string | number;
      width?: string | number;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: (e: { target: YTPlayerInstance }) => void;
        onStateChange?: (e: { target: YTPlayerInstance; data: number }) => void;
        onError?: (e: { target: YTPlayerInstance; data: number }) => void;
      };
    },
  ) => YTPlayerInstance;
};

declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let ytApiPromise: Promise<YTNamespace> | null = null;

function loadYouTubeIframeApi(): Promise<YTNamespace> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("No window"));
  }
  if (window.YT?.Player) {
    return Promise.resolve(window.YT);
  }
  if (ytApiPromise) return ytApiPromise;

  ytApiPromise = new Promise<YTNamespace>((resolve, reject) => {
    let settled = false;
    const timeoutId = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      ytApiPromise = null;
      reject(new Error("YouTube IFrame API load timed out"));
    }, 10_000);

    const prevReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prevReady?.();
      if (!settled && window.YT?.Player) {
        settled = true;
        window.clearTimeout(timeoutId);
        resolve(window.YT);
      }
    };

    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[src="https://www.youtube.com/iframe_api"]',
    );
    if (!existingScript) {
      const script = document.createElement("script");
      script.src = "https://www.youtube.com/iframe_api";
      script.async = true;
      script.onerror = () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timeoutId);
        ytApiPromise = null;
        reject(new Error("Failed to load YouTube IFrame API"));
      };
      document.head.appendChild(script);
    }
  });
  return ytApiPromise;
}

function applyIframePermissions(
  player: YTPlayerInstance | null,
  host: HTMLElement | null,
) {
  const iframe =
    player?.getIframe?.() ?? host?.querySelector<HTMLIFrameElement>("iframe");
  if (iframe) {
    iframe.setAttribute("allow", "autoplay; encrypted-media");
  }
}

export default function LoungeYoutubePlayer({
  playlistId,
  playing,
  shuffle = true,
  volume = 45,
  onTrackChange,
  onStatusChange,
  onControlsReady,
  onClose,
}: {
  playlistId: string;
  playing: boolean;
  shuffle?: boolean;
  volume?: number;
  onTrackChange?: (title: string | null) => void;
  onStatusChange?: (status: LoungePlaybackStatus) => void;
  onControlsReady?: (controls: { next: () => void; prev: () => void } | null) => void;
  onClose?: () => void;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<YTPlayerInstance | null>(null);
  const playingRef = useRef(playing);
  const shuffleRef = useRef(shuffle);
  const volumeRef = useRef(volume);
  const onTrackChangeRef = useRef(onTrackChange);
  const onStatusChangeRef = useRef(onStatusChange);
  const onControlsReadyRef = useRef(onControlsReady);
  const lastReportedTitleRef = useRef<string | null>(null);
  const lastPlayerStateRef = useRef<number>(-1);
  const [localStatus, setLocalStatus] = useState<LoungePlaybackStatus>("idle");

  useEffect(() => {
    playingRef.current = playing;
    shuffleRef.current = shuffle;
    volumeRef.current = volume;
    onTrackChangeRef.current = onTrackChange;
    onStatusChangeRef.current = onStatusChange;
    onControlsReadyRef.current = onControlsReady;
  }, [playing, shuffle, volume, onTrackChange, onStatusChange, onControlsReady]);

  // Preload YouTube IFrame API on mount so Play responds promptly.
  useEffect(() => {
    void loadYouTubeIframeApi().catch(() => {});
  }, []);

  const syncFromTimeline = useCallback(
    (p: YTPlayerInstance) => {
      const data = p.getVideoData?.();
      const title = data?.title?.trim();
      const author = data?.author?.trim();
      if (title) {
        const formatted =
          author && !title.toLowerCase().includes(author.toLowerCase())
            ? `${title} — ${author}`
            : title;
        if (lastReportedTitleRef.current !== formatted) {
          lastReportedTitleRef.current = formatted;
          onTrackChangeRef.current?.(formatted);
        }
      }

      const seconds = p.getCurrentTime?.();
      const index = p.getPlaylistIndex?.();
      if (typeof seconds === "number" && Number.isFinite(seconds) && seconds > 0) {
        writeResumeState({
          playlistId,
          index: typeof index === "number" && index >= 0 ? index : 0,
          seconds,
        });
      }
    },
    [playlistId],
  );

  useEffect(() => {
    if (!playing) {
      return;
    }

    let cancelled = false;
    let blockTimerId: number | null = null;
    let readyTimerId: number | null = null;

    const clearBlockTimer = () => {
      if (blockTimerId !== null) {
        window.clearTimeout(blockTimerId);
        blockTimerId = null;
      }
    };

    const clearReadyTimer = () => {
      if (readyTimerId !== null) {
        window.clearTimeout(readyTimerId);
        readyTimerId = null;
      }
    };

    const reportStatus = (nextStatus: LoungePlaybackStatus) => {
      if (cancelled) return;
      setLocalStatus(nextStatus);
      onStatusChangeRef.current?.(nextStatus);
    };

    const scheduleBlockedCheck = (delayMs = 2_500) => {
      clearBlockTimer();
      blockTimerId = window.setTimeout(() => {
        if (cancelled || !playingRef.current) return;
        const currentState =
          playerRef.current?.getPlayerState?.() ?? lastPlayerStateRef.current;
        if (currentState !== 1 && currentState !== 0) {
          reportStatus("blocked");
        }
      }, delayMs);
    };

    void loadYouTubeIframeApi()
      .then((YT) => {
        if (cancelled || !hostRef.current) return;
        reportStatus("loading");
        const saved = readResumeState(playlistId);

        readyTimerId = window.setTimeout(() => {
          if (!cancelled && playingRef.current) {
            reportStatus("blocked");
          }
        }, 6_000);

        const player = new YT.Player(hostRef.current, {
          height: "126",
          width: "224",
          playerVars: {
            listType: "playlist",
            list: playlistId,
            index: saved?.index ?? 0,
            autoplay: 1,
            loop: 1,
            controls: 1,
            playsinline: 1,
            rel: 0,
            enablejsapi: 1,
            origin: window.location.origin,
          },
          events: {
            onReady: (e) => {
              if (cancelled) return;
              clearReadyTimer();
              applyIframePermissions(e.target, hostRef.current);
              e.target.setLoop(true);
              e.target.setShuffle(shuffleRef.current);
              e.target.unMute();
              e.target.setVolume(volumeRef.current);
              onControlsReadyRef.current?.({
                next: () => {
                  e.target.nextVideo?.();
                  window.setTimeout(() => syncFromTimeline(e.target), 400);
                },
                prev: () => {
                  e.target.previousVideo?.();
                  window.setTimeout(() => syncFromTimeline(e.target), 400);
                },
              });

              if (saved && (saved.index > 0 || saved.seconds > 2)) {
                e.target.loadPlaylist({
                  list: playlistId,
                  listType: "playlist",
                  index: saved.index,
                  startSeconds: saved.seconds,
                });
              } else {
                e.target.playVideo();
              }
              syncFromTimeline(e.target);
              scheduleBlockedCheck(2_500);
            },
            onStateChange: (e) => {
              if (cancelled) return;
              lastPlayerStateRef.current = e.data;
              syncFromTimeline(e.target);
              if (!playingRef.current) return;

              if (e.data === 1) {
                clearReadyTimer();
                clearBlockTimer();
                reportStatus("playing");
              } else if (e.data === 3) {
                clearReadyTimer();
                clearBlockTimer();
                reportStatus("loading");
              } else if (e.data === 0) {
                clearReadyTimer();
                clearBlockTimer();
                reportStatus("playing");
              } else if (e.data === -1 || e.data === 2 || e.data === 5) {
                scheduleBlockedCheck(2_500);
              }
            },
            onError: () => {
              if (cancelled) return;
              clearReadyTimer();
              clearBlockTimer();
              reportStatus("error");
            },
          },
        });
        playerRef.current = player;
        applyIframePermissions(player, hostRef.current);
      })
      .catch(() => {
        if (!cancelled) {
          reportStatus("error");
        }
      });

    return () => {
      cancelled = true;
      clearReadyTimer();
      clearBlockTimer();
      onControlsReadyRef.current?.(null);
      if (playerRef.current) {
        syncFromTimeline(playerRef.current);
        playerRef.current.destroy();
        playerRef.current = null;
      }
      lastPlayerStateRef.current = -1;
      onStatusChangeRef.current?.("idle");
    };
  }, [playing, playlistId, syncFromTimeline]);

  // Capture song title & playback position from the timeline every 3 seconds while playing.
  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => {
      const player = playerRef.current;
      if (player) {
        syncFromTimeline(player);
      }
    }, 3_000);
    return () => window.clearInterval(timer);
  }, [playing, playlistId, syncFromTimeline]);

  useEffect(() => {
    const player = playerRef.current;
    if (!player || !playing) return;
    player.setVolume(volume);
  }, [playing, volume]);

  useEffect(() => {
    const player = playerRef.current;
    if (!player || !playing) return;
    player.setShuffle(shuffle);
  }, [playing, shuffle]);

  useEffect(() => {
    const saveBeforeUnload = () => {
      if (playerRef.current) {
        syncFromTimeline(playerRef.current);
      }
    };
    window.addEventListener("beforeunload", saveBeforeUnload);
    return () => {
      window.removeEventListener("beforeunload", saveBeforeUnload);
    };
  }, [syncFromTimeline]);

  if (!playing) {
    return null;
  }

  const isBlocked = localStatus === "blocked";

  // Keep the player container mounted in one stable tree so YT.Player never remounts;
  // only surface it (bottom-right) if the browser explicitly blocks unmuted autoplay.
  return (
    <div
      aria-hidden={!isBlocked}
      className={
        isBlocked
          ? "fixed right-4 bottom-4 z-40 w-[224px] overflow-hidden rounded-xl border border-amber-400/35 bg-zinc-950/95 shadow-2xl backdrop-blur-md"
          : "pointer-events-none fixed -top-[9999px] -left-[9999px] h-[126px] w-[224px] overflow-hidden opacity-[0.001]"
      }
    >
      {isBlocked && (
        <div className="flex h-8 items-center justify-between border-b border-white/10 px-2.5 text-[11px] font-medium text-amber-200">
          <span>Tap video to allow audio</span>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Stop YouTube Lo-fi"
              className="inline-flex size-6 cursor-pointer items-center justify-center rounded-md text-zinc-400 transition hover:bg-white/10 hover:text-white"
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>
      )}
      <div className="h-[126px] w-[224px] overflow-hidden bg-black">
        <div ref={hostRef} className="h-[126px] w-[224px]" />
      </div>
    </div>
  );
}
