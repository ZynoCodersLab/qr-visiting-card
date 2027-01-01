import { act, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CardPreview } from "@/components/card/card-preview";
import type { QrLayout } from "@/lib/qr-layout";
import { err, ok, type Result } from "@/lib/result";

const { renderQrCanvasMock } = vi.hoisted(() => ({
  renderQrCanvasMock: vi.fn(),
}));

vi.mock("@/lib/qr-renderer", () => ({
  QR_RENDER_ERROR_MESSAGE: "Could not render the QR preview. Try again.",
  renderQrCanvas: renderQrCanvasMock,
}));

const LAYOUT: QrLayout = {
  version: 1,
  moduleCount: 21,
  errorCorrectionLevel: "M",
  utf8ByteLength: 5,
  densityWarning: false,
  trimWidthPx: 1050,
  trimHeightPx: 600,
  qrBoxPx: 504,
  marginPx: 72,
  qrOriginX: 273,
  qrOriginY: 48,
};

function makeCanvas(token: string): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.dataset.token = token;
  return canvas;
}

describe("CardPreview", () => {
  beforeEach(() => {
    renderQrCanvasMock.mockReset();
  });

  it("shows the clean empty placeholder and US caption without rendering a QR", () => {
    render(<CardPreview state="empty" />);

    expect(screen.getByText("Live card preview")).toBeInTheDocument();
    expect(
      screen.getByText("US 3.5 x 2 in (88.9 x 50.8 mm)"),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Enter your name and phone number to generate your QR card.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("img", { name: "QR code preview" }),
    ).not.toBeInTheDocument();
    expect(renderQrCanvasMock).not.toHaveBeenCalled();
  });

  it("renders the QR canvas at a clamped device pixel ratio", async () => {
    renderQrCanvasMock.mockResolvedValue(ok(makeCanvas("ready")));
    const dprSpy = vi
      .spyOn(window, "devicePixelRatio", "get")
      .mockReturnValue(4);
    try {
      render(
        <CardPreview state="ready" payload="BEGIN:VCARD" layout={LAYOUT} />,
      );

      await waitFor(() => {
        expect(renderQrCanvasMock).toHaveBeenCalledWith({
          payload: "BEGIN:VCARD",
          layout: LAYOUT,
          pixelScale: 3,
        });
      });
      const host = screen.getByRole("img", { name: "QR code preview" });
      await waitFor(() => {
        expect(host.querySelector("canvas")).not.toBeNull();
      });
      expect(host.querySelector("canvas")?.dataset.token).toBe("ready");
      expect(screen.queryByText("BEGIN:VCARD")).not.toBeInTheDocument();
    } finally {
      dprSpy.mockRestore();
    }
  });

  it("shows the non-blocking density warning for dense QR versions", async () => {
    renderQrCanvasMock.mockResolvedValue(ok(makeCanvas("dense")));
    render(
      <CardPreview
        state="ready"
        payload="dense payload"
        layout={{ ...LAYOUT, version: 15, densityWarning: true }}
      />,
    );

    expect(
      await screen.findByText(
        "QR code is dense for a US card. Consider shortening optional fields or links for easier scanning.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("img", { name: "QR code preview" }),
    ).toBeInTheDocument();
  });

  it("shows the capacity overflow message without rendering", () => {
    render(
      <CardPreview
        state="overflow"
        overflowMessage="Contact details exceed QR code capacity. Shorten optional fields or links."
      />,
    );

    expect(
      screen.getByText(
        "Contact details exceed QR code capacity. Shorten optional fields or links.",
      ),
    ).toBeInTheDocument();
    expect(renderQrCanvasMock).not.toHaveBeenCalled();
  });

  it("shows a safe inline error on render failure and retries on demand", async () => {
    renderQrCanvasMock
      .mockResolvedValueOnce(err("qr_render_failed", "raw internal details"))
      .mockResolvedValueOnce(ok(makeCanvas("retried")));
    const { rerender } = render(
      <CardPreview
        state="ready"
        payload="private contact payload"
        layout={LAYOUT}
        retryToken={0}
      />,
    );

    expect(
      await screen.findByText("Could not render the QR preview. Try again."),
    ).toBeInTheDocument();
    expect(screen.queryByText("raw internal details")).not.toBeInTheDocument();
    expect(
      screen.queryByText("private contact payload"),
    ).not.toBeInTheDocument();

    rerender(
      <CardPreview
        state="ready"
        payload="private contact payload"
        layout={LAYOUT}
        retryToken={1}
      />,
    );

    await waitFor(() => {
      expect(
        screen
          .getByRole("img", { name: "QR code preview" })
          .querySelector("canvas")?.dataset.token,
      ).toBe("retried");
    });
    expect(
      screen.queryByText("Could not render the QR preview. Try again."),
    ).not.toBeInTheDocument();
  });

  it("debounces rapid payload updates and renders only the latest", async () => {
    vi.useFakeTimers();
    try {
      renderQrCanvasMock.mockImplementation(
        ({ payload }: { payload: string }) =>
          Promise.resolve(ok(makeCanvas(payload))),
      );
      const { rerender } = render(
        <CardPreview state="ready" payload="first" layout={LAYOUT} />,
      );
      rerender(<CardPreview state="ready" payload="second" layout={LAYOUT} />);
      rerender(<CardPreview state="ready" payload="third" layout={LAYOUT} />);

      expect(renderQrCanvasMock).not.toHaveBeenCalled();

      await act(async () => {
        vi.advanceTimersByTime(119);
      });
      expect(renderQrCanvasMock).not.toHaveBeenCalled();

      await act(async () => {
        vi.advanceTimersByTime(1);
      });
      expect(renderQrCanvasMock).toHaveBeenCalledTimes(1);
      expect(renderQrCanvasMock).toHaveBeenCalledWith({
        payload: "third",
        layout: LAYOUT,
        pixelScale: 1,
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it("cancels a pending debounced render on unmount", async () => {
    vi.useFakeTimers();
    try {
      const { unmount } = render(
        <CardPreview state="ready" payload="pending" layout={LAYOUT} />,
      );
      unmount();
      await act(async () => {
        vi.advanceTimersByTime(120);
      });
      expect(renderQrCanvasMock).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it("ignores stale async renders when input changes", async () => {
    vi.useFakeTimers();
    try {
      let resolveFirst:
        | ((
            value: Result<
              HTMLCanvasElement,
              "qr_load_failed" | "qr_render_failed"
            >,
          ) => void)
        | undefined;
      let resolveSecond:
        | ((
            value: Result<
              HTMLCanvasElement,
              "qr_load_failed" | "qr_render_failed"
            >,
          ) => void)
        | undefined;
      renderQrCanvasMock
        .mockImplementationOnce(
          () =>
            new Promise((resolve) => {
              resolveFirst = resolve;
            }),
        )
        .mockImplementationOnce(
          () =>
            new Promise((resolve) => {
              resolveSecond = resolve;
            }),
        );

      const { rerender } = render(
        <CardPreview state="ready" payload="first payload" layout={LAYOUT} />,
      );
      await act(async () => {
        vi.advanceTimersByTime(120);
      });
      rerender(
        <CardPreview state="ready" payload="second payload" layout={LAYOUT} />,
      );
      await act(async () => {
        vi.advanceTimersByTime(120);
      });
      expect(renderQrCanvasMock).toHaveBeenCalledTimes(2);

      await act(async () => {
        resolveSecond?.(ok(makeCanvas("second")));
      });
      expect(
        screen
          .getByRole("img", { name: "QR code preview" })
          .querySelector("canvas")?.dataset.token,
      ).toBe("second");

      await act(async () => {
        resolveFirst?.(ok(makeCanvas("first")));
      });
      expect(
        screen
          .getByRole("img", { name: "QR code preview" })
          .querySelector("canvas")?.dataset.token,
      ).toBe("second");
    } finally {
      vi.useRealTimers();
    }
  });
});
