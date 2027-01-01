"use client";

import { useEffect, useRef, useState } from "react";
import { BrandMark } from "@/components/layout/brand-mark";
import { Alert, AlertDescription } from "@/components/ui/alert";
import type { QrLayout } from "@/lib/qr-layout";
import { QR_RENDER_ERROR_MESSAGE, renderQrCanvas } from "@/lib/qr-renderer";
import { TEMPLATES } from "@/lib/templates";

export const DENSITY_WARNING_MESSAGE =
  "QR code is dense for a US card. Consider shortening optional fields or links for easier scanning.";

export type CardPreviewState = "empty" | "ready" | "overflow";

export interface CardPreviewProps {
  state: CardPreviewState;
  payload?: string | null;
  layout?: QrLayout | null;
  overflowMessage?: string | null;
  retryToken?: number;
  onRenderErrorChange?: (hasError: boolean) => void;
}

const TEMPLATE = TEMPLATES["minimal-light"];
const PREVIEW_RENDER_DEBOUNCE_MS = 120;

function previewSignature(payload: string | null, layout: QrLayout | null) {
  if (payload === null || layout === null) {
    return "";
  }
  return [
    layout.version,
    layout.moduleCount,
    layout.qrBoxPx,
    layout.marginPx,
    layout.errorCorrectionLevel,
    payload,
  ].join(":");
}

export function CardPreview({
  state,
  payload = null,
  layout = null,
  overflowMessage = null,
  retryToken = 0,
  onRenderErrorChange,
}: CardPreviewProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const tokenRef = useRef(0);
  const [renderError, setRenderError] = useState<{
    signature: string;
    message: string;
  } | null>(null);

  const signature = previewSignature(payload, layout);

  useEffect(() => {
    const token = tokenRef.current + 1;
    tokenRef.current = token;

    if (state !== "ready" || payload === null || layout === null) {
      return;
    }

    const host = hostRef.current;
    if (!host) {
      return;
    }

    let cancelled = false;

    const pixelScale = Math.min(
      Math.max(
        typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1,
        1,
      ),
      3,
    );

    const currentSignature = previewSignature(payload, layout);

    const timer = window.setTimeout(() => {
      void renderQrCanvas({ payload, layout, pixelScale }).then((result) => {
        if (cancelled || tokenRef.current !== token) {
          return;
        }
        const currentHost = hostRef.current;
        if (!currentHost) {
          return;
        }
        if (!result.ok) {
          currentHost.replaceChildren();
          setRenderError({
            signature: currentSignature,
            message: QR_RENDER_ERROR_MESSAGE,
          });
          return;
        }
        const canvas = result.data;
        canvas.style.width = "100%";
        canvas.style.height = "100%";
        canvas.style.display = "block";
        currentHost.replaceChildren(canvas);
        setRenderError(null);
      });
    }, PREVIEW_RENDER_DEBOUNCE_MS);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [state, payload, layout, retryToken]);

  const isReady = state === "ready" && payload !== null && layout !== null;
  const visibleRenderError =
    isReady && renderError?.signature === signature
      ? renderError.message
      : null;

  useEffect(() => {
    onRenderErrorChange?.(visibleRenderError !== null);
  }, [onRenderErrorChange, visibleRenderError]);

  return (
    <figure className="flex flex-col gap-3">
      <figcaption className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="text-section-title text-ink-muted">
          Live card preview
        </span>
        <span className="font-mono text-mono tabular-nums text-ink-muted">
          US 3.5 x 2 in (88.9 x 50.8 mm)
        </span>
      </figcaption>

      <div
        className="flex aspect-7/4 w-full max-w-140 items-center justify-center overflow-hidden rounded-none border border-card-ring shadow-preview"
        style={{ backgroundColor: TEMPLATE.backgroundColor }}
        data-testid="card-preview-surface"
      >
        {isReady ? (
          <div
            ref={hostRef}
            role="img"
            aria-label="QR code preview"
            className="flex aspect-square items-center justify-center"
            style={{ height: "84%" }}
          />
        ) : (
          <div
            className="flex flex-col items-center gap-3 px-6 text-center"
            style={{ color: TEMPLATE.accentColor }}
          >
            <BrandMark className="size-10" />
            {state === "empty" ? (
              <p className="max-w-xs text-helper">
                Enter your name and phone number to generate your QR card.
              </p>
            ) : null}
          </div>
        )}
      </div>

      {state === "overflow" && overflowMessage ? (
        <Alert variant="danger" role="alert">
          <AlertDescription>{overflowMessage}</AlertDescription>
        </Alert>
      ) : null}

      {visibleRenderError ? (
        <Alert variant="danger" role="alert">
          <AlertDescription>{visibleRenderError}</AlertDescription>
        </Alert>
      ) : null}

      {isReady && layout?.densityWarning ? (
        <Alert variant="warning" role="status">
          <AlertDescription>{DENSITY_WARNING_MESSAGE}</AlertDescription>
        </Alert>
      ) : null}
    </figure>
  );
}
