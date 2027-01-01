import { useState } from "react";
import { useAction } from "convex/react";
import { Link } from "react-router-dom";
import { ArrowRight, Globe, Loader2, Sparkles } from "lucide-react";
import { api } from "@/convex/_generated/api.js";
import type { PublicDiagnosticResult } from "@/convex/plg.ts";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card.tsx";
import { Input } from "@/components/ui/input.tsx";
import { getErrorMessage } from "@/lib/errors.ts";

export default function DiagnosticPage() {
  const runDiagnostic = useAction(api.plg.runPublicUrlDiagnostic);
  const [url, setUrl] = useState("");
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PublicDiagnosticResult | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!url.trim() || running) return;
    setRunning(true);
    setError(null);
    try {
      const res = await runDiagnostic({ url: url.trim() });
      setResult(res);
    } catch (err) {
      setError(getErrorMessage(err, "Could not analyze that website right now."));
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b bg-background/90 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4 sm:px-6">
          <Link to="/" className="flex items-center gap-2 font-semibold">
            <span className="flex size-7 items-center justify-center rounded-lg bg-primary text-xs font-bold text-primary-foreground">
              O
            </span>
            <span>GROWTH AGENT</span>
          </Link>
          <Button asChild variant="outline" size="sm">
            <Link to="/">Sign In / Launch Free</Link>
          </Button>
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-8 px-4 py-10 sm:px-6">
        <div className="space-y-3 text-center">
          <Badge variant="outline" className="gap-1.5 border-primary/30 bg-primary/5 text-primary">
            <Sparkles className="size-3" />
            5-Minute URL Diagnostic Sandbox
          </Badge>
          <h1 className="font-serif text-3xl font-semibold tracking-tight sm:text-4xl">
            Paste your website. Get a live Lead Form &amp; Growth Audit.
          </h1>
          <p className="mx-auto max-w-2xl text-sm text-muted-foreground">
            GIA crawls your site, scores 4 conversion pillars, and drafts your first interactive Lead Form or WhatsApp Rotator — no sign-up required to test.
          </p>
        </div>

        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="mx-auto flex max-w-2xl flex-col gap-2.5 sm:flex-row"
        >
          <div className="relative flex-1">
            <Globe className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="https://yourcompany.com"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              className="h-11 pl-9 text-sm"
            />
          </div>
          <Button
            type="submit"
            disabled={running || !url.trim()}
            className="h-11 cursor-pointer gap-2 px-5"
          >
            {running ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Crawling &amp; Auditing...
              </>
            ) : (
              <>
                Run 5-Min Diagnostic
                <ArrowRight className="size-4" />
              </>
            )}
          </Button>
        </form>

        {error && (
          <p className="mx-auto max-w-2xl rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-center text-xs text-red-600 dark:text-red-400">
            {error}
          </p>
        )}

        {result && (
          <div className="space-y-6">
            <Card>
              <CardHeader className="flex-row flex-wrap items-center justify-between gap-4">
                <div>
                  <CardTitle className="text-xl">{result.businessName}</CardTitle>
                  <CardDescription className="mt-1">{result.summary}</CardDescription>
                </div>
                <div className="rounded-xl border bg-primary/10 px-4 py-2 text-center">
                  <p className="text-[11px] font-medium text-muted-foreground">
                    Foundation Health
                  </p>
                  <p className="text-2xl font-bold text-primary">
                    {result.overallScore}/100
                  </p>
                </div>
              </CardHeader>
              <CardContent className="grid gap-3 sm:grid-cols-2">
                {result.pillars.map((pillar) => (
                  <div key={pillar.name} className="rounded-lg border p-3.5 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold">{pillar.name}</span>
                      <Badge variant="secondary" className="text-[11px]">
                        {pillar.score}/100
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">{pillar.finding}</p>
                  </div>
                ))}
              </CardContent>
            </Card>

            <Card className="border-primary/30">
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <CardTitle className="text-base">
                      Drafted {result.recommendedAsset === "rotator" ? "WhatsApp Rotator" : "Lead Form"} Preview
                    </CardTitle>
                    <CardDescription>{result.draftDescription}</CardDescription>
                  </div>
                  <Button asChild size="sm" className="cursor-pointer gap-1.5">
                    <Link to={`/?diagnostic=${encodeURIComponent(result.url)}`}>
                      Launch This Free in GROWTH AGENT
                      <ArrowRight className="size-3.5" />
                    </Link>
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2.5 rounded-lg border bg-muted/20 p-4">
                  <p className="text-sm font-semibold">{result.draftTitle}</p>
                  {result.draftFields.map((f, i) => (
                    <div key={`${f.label}-${i}`} className="space-y-1">
                      <p className="text-[11px] font-medium text-muted-foreground">
                        {f.label}
                      </p>
                      <div className="rounded-md border bg-background px-2.5 py-1.5 text-xs text-muted-foreground">
                        {f.placeholder || f.label}
                      </div>
                    </div>
                  ))}
                </div>
                <div className="flex flex-col justify-between space-y-3 rounded-lg border bg-emerald-500/5 p-4">
                  <div className="space-y-1.5">
                    <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                      Prefilled WhatsApp Speed-to-Lead Message
                    </p>
                    <p className="rounded-lg border bg-background p-3 text-xs leading-relaxed">
                      {result.draftWhatsappMessage}
                    </p>
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    Launch free to publish this form, connect WhatsApp, and track conversions automatically.
                  </p>
                </div>
              </CardContent>
            </Card>
          </div>
        )}
      </main>
    </div>
  );
}
