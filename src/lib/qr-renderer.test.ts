// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { QrLayout } from "@/lib/qr-layout";
import {
  QR_RENDER_ERROR_MESSAGE,
  buildQrOptions,
  encodeQrData,
  renderQrCanvas,
} from "@/lib/qr-renderer";
import { TEMPLATES } from "@/lib/templates";

const { QRCodeStylingMock, qrState } = vi.hoisted(() => {
  const state = {
    options: [] as unknown[],
    append: vi.fn<(container: HTMLElement) => void>(),
    getRawData: vi.fn<(type: string) => Promise<unknown>>(),
    connectedAtAppend: [] as boolean[],
    canvasInContainer: true,
  };
  class MockQRCodeStyling {
    options: unknown;

    constructor(options: unknown) {
      this.options = options;
      state.options.push(options);
    }

    append(container: HTMLElement) {
      state.connectedAtAppend.push(container.isConnected);
      state.append(container);
      if (state.canvasInContainer) {
        const canvas = document.createElement("canvas");
        canvas.dataset.qrCanvas = "true";
        container.appendChild(canvas);
      }
    }

    getRawData(type: string) {
      return state.getRawData(type);
    }
  }
  return { QRCodeStylingMock: MockQRCodeStyling, qrState: state };
});

vi.mock("qr-code-styling", () => ({
  default: QRCodeStylingMock,
}));

function makeLayout(overrides: Partial<QrLayout> = {}): QrLayout {
  return {
    version: 4,
    moduleCount: 33,
    errorCorrectionLevel: "M",
    utf8ByteLength: 42,
    densityWarning: false,
    trimWidthPx: 1050,
    trimHeightPx: 600,
    qrBoxPx: 504,
    marginPx: 50,
    qrOriginX: 273,
    qrOriginY: 48,
    ...overrides,
  };
}

describe("encodeQrData", () => {
  it("returns an empty string unchanged for an empty payload", () => {
    expect(encodeQrData("")).toBe("");
  });

  // covers: AC-6
  it("encodes Unicode text as a binary string of UTF-8 bytes", () => {
    expect(encodeQrData("é東京😀")).toBe(
      "\u00c3\u00a9\u00e6\u009d\u00b1\u00e4\u00ba\u00ac\u00f0\u009f\u0098\u0080",
    );
  });
});

describe("buildQrOptions", () => {
  // covers: AC-6
  it("builds canonical canvas options with explicit QR parameters and light defaults", () => {
    const layout = makeLayout();

    expect(buildQrOptions({ payload: "abc", layout })).toEqual({
      type: "canvas",
      width: 504,
      height: 504,
      margin: 50,
      data: "abc",
      qrOptions: {
        typeNumber: 4,
        mode: "Byte",
        errorCorrectionLevel: "M",
      },
      dotsOptions: {
        type: "square",
        color: "#111827",
      },
      cornersSquareOptions: {
        type: "square",
        color: "#111827",
      },
      cornersDotOptions: {
        type: "square",
        color: "#111827",
      },
      backgroundOptions: {
        color: "#FFFFFF",
      },
    });
  });

  // covers: AC-6
  it("uses the selected template QR style, colors, and error correction level", () => {
    const options = buildQrOptions({
      payload: "abc",
      layout: makeLayout({ errorCorrectionLevel: "H", version: 7 }),
      template: TEMPLATES["soft-accent"],
    });

    expect(options.dotsOptions).toEqual({
      type: "rounded",
      color: "#1E3A8A",
    });
    expect(options.cornersSquareOptions).toEqual({
      type: "extra-rounded",
      color: "#1E3A8A",
    });
    expect(options.cornersDotOptions).toEqual({
      type: "dot",
      color: "#1E3A8A",
    });
    expect(options.backgroundOptions).toEqual({ color: "#EFF6FF" });
    expect(options.qrOptions).toEqual({
      typeNumber: 7,
      mode: "Byte",
      errorCorrectionLevel: "H",
    });
  });

  // covers: AC-6
  it("scales the box and margin by pixelScale", () => {
    const options = buildQrOptions({
      payload: "abc",
      layout: makeLayout(),
      pixelScale: 2,
    });

    expect(options.width).toBe(1008);
    expect(options.height).toBe(1008);
    expect(options.margin).toBe(100);
  });

  // covers: AC-6
  it("falls back to scale 1 when pixelScale is not a positive finite number", () => {
    for (const pixelScale of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
      const options = buildQrOptions({
        payload: "abc",
        layout: makeLayout(),
        pixelScale,
      });
      expect(options.width).toBe(504);
      expect(options.height).toBe(504);
      expect(options.margin).toBe(50);
    }
  });

  // covers: AC-6
  it("encodes the payload as UTF-8 bytes", () => {
    const options = buildQrOptions({
      payload: "é",
      layout: makeLayout(),
    });

    expect(options.data).toBe("\u00c3\u00a9");
  });
});

describe("renderQrCanvas", () => {
  beforeEach(() => {
    qrState.options.length = 0;
    qrState.append.mockReset();
    qrState.getRawData.mockReset();
    qrState.connectedAtAppend.length = 0;
    qrState.canvasInContainer = true;
    qrState.getRawData.mockResolvedValue(
      new Blob(["png"], { type: "image/png" }),
    );
  });

  // covers: AC-6
  it("appends to a detached container, awaits PNG raw data, and returns the rendered canvas", async () => {
    let resolveRaw: ((value: unknown) => void) | undefined;
    qrState.getRawData.mockReturnValueOnce(
      new Promise<unknown>((resolve) => {
        resolveRaw = resolve;
      }),
    );
    const layout = makeLayout();

    const promise = renderQrCanvas({ payload: "hello", layout, pixelScale: 2 });
    await vi.waitFor(() => {
      expect(qrState.getRawData).toHaveBeenCalledWith("png");
    });

    expect(qrState.options[0]).toEqual(
      buildQrOptions({ payload: "hello", layout, pixelScale: 2 }),
    );
    expect(qrState.append).toHaveBeenCalledTimes(1);
    const container = qrState.append.mock.calls[0]?.[0] as HTMLDivElement;
    expect(container.isConnected).toBe(false);
    expect(qrState.connectedAtAppend).toEqual([false]);

    let settled = false;
    void promise.then(() => {
      settled = true;
    });
    await Promise.resolve();
    expect(settled).toBe(false);

    resolveRaw?.(new Blob(["png"], { type: "image/png" }));
    const result = await promise;

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.dataset.qrCanvas).toBe("true");
      expect(result.data).toBe(container.querySelector("canvas"));
    }
  });

  // covers: AC-6
  it("returns qr_render_failed when raw PNG data is unavailable", async () => {
    qrState.getRawData.mockResolvedValueOnce(null);

    const result = await renderQrCanvas({
      payload: "hello",
      layout: makeLayout(),
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("qr_render_failed");
      expect(result.error.message).toBe(QR_RENDER_ERROR_MESSAGE);
    }
  });

  // covers: AC-6
  it("returns qr_render_failed when no canvas was appended", async () => {
    qrState.canvasInContainer = false;

    const result = await renderQrCanvas({
      payload: "hello",
      layout: makeLayout(),
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("qr_render_failed");
      expect(result.error.message).toBe(QR_RENDER_ERROR_MESSAGE);
    }
  });

  // covers: AC-6
  it("returns a safe qr_render_failed error when rendering throws", async () => {
    qrState.getRawData.mockRejectedValueOnce(new Error("secret raw failure"));

    const result = await renderQrCanvas({
      payload: "hello",
      layout: makeLayout(),
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("qr_render_failed");
      expect(result.error.message).toBe(QR_RENDER_ERROR_MESSAGE);
      expect(result.error.message).not.toContain("secret");
    }
  });

  // covers: AC-6
  it("returns qr_render_failed when document is unavailable", async () => {
    vi.stubGlobal("document", undefined);
    try {
      const result = await renderQrCanvas({
        payload: "hello",
        layout: makeLayout(),
      });
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.code).toBe("qr_render_failed");
        expect(result.error.message).toBe(QR_RENDER_ERROR_MESSAGE);
      }
    } finally {
      vi.unstubAllGlobals();
    }
  });

  // covers: AC-6
  it("imports the QR library lazily only when rendering is requested", async () => {
    vi.resetModules();
    let factoryCalls = 0;
    vi.doMock("qr-code-styling", () => {
      factoryCalls += 1;
      return { default: QRCodeStylingMock };
    });
    try {
      const { renderQrCanvas: isolatedRender } =
        await import("@/lib/qr-renderer");
      expect(factoryCalls).toBe(0);

      const result = await isolatedRender({
        payload: "hello",
        layout: makeLayout(),
      });
      expect(result.ok).toBe(true);
      expect(factoryCalls).toBeGreaterThan(0);
    } finally {
      vi.doUnmock("qr-code-styling");
      vi.resetModules();
    }
  });

  // covers: AC-6
  it("returns qr_load_failed when the QR library cannot be loaded", async () => {
    vi.resetModules();
    vi.doMock("qr-code-styling", () => {
      throw new Error("chunk load failed");
    });
    try {
      const { renderQrCanvas: isolatedRender } =
        await import("@/lib/qr-renderer");
      const result = await isolatedRender({
        payload: "hello",
        layout: makeLayout(),
      });
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.code).toBe("qr_load_failed");
        expect(result.error.message).toBe(QR_RENDER_ERROR_MESSAGE);
      }
    } finally {
      vi.doUnmock("qr-code-styling");
      vi.resetModules();
    }
  });
});
