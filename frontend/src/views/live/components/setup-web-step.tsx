import { useEffect, useId, useRef, useState } from "react";
import { AlertCircle } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Input } from "@/components/ui/input.tsx";
import { Label } from "@/components/ui/label.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { getErrorMessage } from "@/live/forms.ts";
import { normalizeWebUrl } from "@/live/setup.ts";
import { liveClient } from "@/live/session.ts";
import {
  StreamStepsPanel,
  type StreamStepItem,
} from "./live-page-shell.tsx";
import { SetupFieldError, SetupHeading } from "./setup-shared.tsx";

export function SetupWebStep({
  initialUrl,
  onExtracted,
  onSkip,
  onPostpone,
}: {
  initialUrl: string;
  onExtracted: () => Promise<void>;
  onSkip: () => void;
  onPostpone: () => void;
}) {
  const urlInputId = useId();
  const [url, setUrl] = useState(initialUrl);
  const [inputError, setInputError] = useState<string | null>(null);
  const [extractError, setExtractError] = useState<string | null>(null);
  const [extracting, setExtracting] = useState(false);
  const [steps, setSteps] = useState<StreamStepItem[]>([]);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const handleSkip = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    onSkip();
  };

  const handleSubmit = async () => {
    if (extracting) return;
    const normalized = normalizeWebUrl(url);
    if (normalized === "") {
      setInputError("Masukkan alamat halaman web.");
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setInputError(null);
    setExtractError(null);
    setSteps([]);
    setExtracting(true);

    try {
      await liveClient().extractProfile(
        normalized,
        (event) => {
          if (event.event === "langkah" && !controller.signal.aborted) {
            setSteps((prev) => [...prev, event.data]);
          }
        },
        controller.signal,
      );
      if (controller.signal.aborted) return;
      await onExtracted();
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") return;
      setSteps([]);
      setExtractError(getErrorMessage(err));
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      if (!controller.signal.aborted) {
        setExtracting(false);
      }
    }
  };

  return (
    <div className="space-y-6">
      <SetupHeading
        title="Punya halaman web toko?"
        help="Kalau ada, kami baca dulu supaya Anda tinggal memeriksa."
      />

      <form
        onSubmit={(event) => {
          event.preventDefault();
          void handleSubmit();
        }}
        className="space-y-5"
        noValidate
      >
        <div className="space-y-1.5">
          <Label htmlFor={urlInputId}>Alamat halaman web</Label>
          <Input
            id={urlInputId}
            type="text"
            inputMode="url"
            autoComplete="url"
            value={url}
            onChange={(event) => {
              setUrl(event.target.value);
              if (inputError) setInputError(null);
              if (extractError) setExtractError(null);
            }}
            placeholder="https://contoh-usaha.id"
            disabled={extracting}
            aria-invalid={inputError !== null}
            className="h-11 bg-background"
          />
          <SetupFieldError message={inputError ?? undefined} />
        </div>

        <StreamStepsPanel
          title={
            extracting
              ? "Sedang membaca halaman web..."
              : "Selesai membaca halaman"
          }
          steps={steps}
          running={extracting}
        />

        {extractError && (
          <Alert variant="destructive" role="alert">
            <AlertCircle />
            <AlertTitle className="line-clamp-none">
              Kita isi bersama saja, lima pertanyaan.
            </AlertTitle>
            <AlertDescription className="space-y-3 break-words">
              <p className="text-xs text-muted-foreground">{extractError}</p>
              <Button
                type="button"
                variant="outline"
                onClick={handleSkip}
                className="min-h-11 cursor-pointer text-foreground"
              >
                Mulai isi
              </Button>
            </AlertDescription>
          </Alert>
        )}

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <Button
            type="submit"
            disabled={extracting}
            className="min-h-11 cursor-pointer"
          >
            {extracting && <Spinner className="size-4" />}
            Baca halaman
          </Button>
          {extracting ? (
            <Button
              type="button"
              variant="outline"
              onClick={handleSkip}
              className="min-h-11 cursor-pointer"
            >
              Isi sendiri saja
            </Button>
          ) : (
            <Button
              type="button"
              variant="outline"
              onClick={handleSkip}
              className="min-h-11 cursor-pointer"
            >
              Tidak punya, isi sendiri
            </Button>
          )}
          <Button
            type="button"
            variant="ghost"
            onClick={onPostpone}
            className="min-h-11 cursor-pointer text-muted-foreground sm:ml-auto"
          >
            Nanti saja
          </Button>
        </div>
      </form>
    </div>
  );
}
