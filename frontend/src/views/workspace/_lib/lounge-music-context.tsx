import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useLocation } from "react-router-dom";
import LoungeYoutubePlayer from "../lounge/_components/lounge-youtube-player.tsx";
import {
  LoungeMusicContext,
  type LoungeMusicContextValue,
  type LoungePlaybackStatus,
} from "./use-lounge-music.ts";

const LOUNGE_PLAYLIST_ID = "PLKil_dFG_87Sqm1tGYQ0gmOZOdDSYbgSw";
const KEEP_PLAYING_KEY = "lounge:keep-playing";
const SHUFFLE_KEY = "lounge:shuffle";

export function LoungeMusicProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const { pathname } = useLocation();
  const isLoungeRoute = pathname.endsWith("/lounge");
  const prevIsLoungeRef = useRef(isLoungeRoute);

  const [lofiOn, setLofiOnState] = useState(false);
  const [playbackStatus, setPlaybackStatus] =
    useState<LoungePlaybackStatus>("idle");
  const [keepPlaying, setKeepPlaying] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(KEEP_PLAYING_KEY) === "true";
    } catch {
      return false;
    }
  });
  const [shuffle, setShuffle] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem(SHUFFLE_KEY);
      return saved === null ? true : saved === "true";
    } catch {
      return true;
    }
  });
  const [trackTitle, setTrackTitle] = useState<string | null>(null);

  const lofiOnRef = useRef(lofiOn);
  const controlsRef = useRef<{ next: () => void; prev: () => void } | null>(null);

  useEffect(() => {
    lofiOnRef.current = lofiOn;
  }, [lofiOn]);

  useEffect(() => {
    try {
      window.localStorage.setItem(KEEP_PLAYING_KEY, String(keepPlaying));
    } catch {
      // ignore storage errors
    }
  }, [keepPlaying]);

  useEffect(() => {
    try {
      window.localStorage.setItem(SHUFFLE_KEY, String(shuffle));
    } catch {
      // ignore storage errors
    }
  }, [shuffle]);

  const setLofiOn = useCallback(
    (next: boolean | ((prev: boolean) => boolean)) => {
      const resolved =
        typeof next === "function" ? next(lofiOnRef.current) : next;
      lofiOnRef.current = resolved;
      setLofiOnState(resolved);
      setPlaybackStatus(resolved ? "loading" : "idle");
    },
    [],
  );

  const toggleLofi = useCallback(() => {
    const nextOn = !lofiOnRef.current;
    lofiOnRef.current = nextOn;
    setLofiOnState(nextOn);
    setPlaybackStatus(nextOn ? "loading" : "idle");
  }, []);

  // If the user navigates away from The Lounge without "Keep Playing" enabled, pause music.
  useEffect(() => {
    const wasLounge = prevIsLoungeRef.current;
    prevIsLoungeRef.current = isLoungeRoute;
    if (wasLounge && !isLoungeRoute && !keepPlaying) {
      setLofiOn(false);
    }
  }, [isLoungeRoute, keepPlaying, setLofiOn]);

  const handleYoutubeStatusChange = useCallback((status: LoungePlaybackStatus) => {
    if (!lofiOnRef.current) return;
    setPlaybackStatus(status);
  }, []);

  const handleYoutubeClose = useCallback(() => {
    setLofiOn(false);
  }, [setLofiOn]);

  const nextTrack = useCallback(() => {
    controlsRef.current?.next();
  }, []);

  const prevTrack = useCallback(() => {
    controlsRef.current?.prev();
  }, []);

  const value = useMemo<LoungeMusicContextValue>(
    () => ({
      lofiOn,
      setLofiOn,
      toggleLofi,
      playbackStatus,
      keepPlaying,
      setKeepPlaying,
      shuffle,
      setShuffle,
      nextTrack,
      prevTrack,
      trackTitle,
    }),
    [
      lofiOn,
      setLofiOn,
      toggleLofi,
      playbackStatus,
      keepPlaying,
      shuffle,
      nextTrack,
      prevTrack,
      trackTitle,
    ],
  );

  return (
    <LoungeMusicContext.Provider value={value}>
      {children}
      <LoungeYoutubePlayer
        playlistId={LOUNGE_PLAYLIST_ID}
        playing={lofiOn}
        shuffle={shuffle}
        onTrackChange={setTrackTitle}
        onStatusChange={handleYoutubeStatusChange}
        onControlsReady={(c) => {
          controlsRef.current = c;
        }}
        onClose={handleYoutubeClose}
      />
    </LoungeMusicContext.Provider>
  );
}
