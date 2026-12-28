"use client";

import { useMemo } from "react";
import { generateDeterministicQrMatrix } from "@/api/growthWorkbench";
import { IconDownload } from "./icons";
import { Button } from "./ui";

export function QrCodeSvg({
  value,
  label,
  sizePx = 156,
  downloadFilename,
}: {
  value: string;
  label: string;
  sizePx?: number;
  downloadFilename?: string;
}) {
  const matrix = useMemo(() => generateDeterministicQrMatrix(value, 21), [value]);
  const cells = matrix.length;
  const viewSize = cells + 2;

  function handleDownload() {
    const rects = matrix
      .flatMap((row, r) =>
        row.map((on, c) =>
          on ? `<rect x="${c + 1}" y="${r + 1}" width="1" height="1" fill="#111827" />` : "",
        ),
      )
      .filter(Boolean)
      .join("");
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${viewSize} ${viewSize}" width="512" height="512"><rect width="${viewSize}" height="${viewSize}" fill="#ffffff"/>${rects}</svg>`;
    const blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = downloadFilename?.endsWith(".svg")
      ? downloadFilename
      : `${downloadFilename || "flowkestra-qr"}.svg`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  return (
    <div className="inline-flex flex-col items-center gap-2">
      <div className="rounded-[10px] border border-[var(--fk-border-default)] bg-white p-2.5">
        <svg
          role="img"
          aria-label={label}
          viewBox={`0 0 ${viewSize} ${viewSize}`}
          width={sizePx}
          height={sizePx}
          className="block"
        >
          <rect width={viewSize} height={viewSize} fill="#ffffff" />
          {matrix.map((row, r) =>
            row.map((on, c) =>
              on ? (
                <rect
                  key={`${r}-${c}`}
                  x={c + 1}
                  y={r + 1}
                  width={1}
                  height={1}
                  fill="#111827"
                />
              ) : null,
            ),
          )}
        </svg>
      </div>
      {downloadFilename ? (
        <Button
          variant="secondary"
          className="min-h-[30px] gap-1.5 px-2.5 text-xs sm:min-h-[28px]"
          onClick={handleDownload}
        >
          <IconDownload className="h-3.5 w-3.5" />
          Unduh SVG QR
        </Button>
      ) : null}
    </div>
  );
}
