// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  EXPORT_ERROR_MESSAGE,
  renderCardPngBlob,
  triggerPngDownload,
} from "@/lib/export-png";
import { QR_CAPACITY_MESSAGE } from "@/lib/qr-layout";
import { err, ok } from "@/lib/result";
import { createDefaultCard, type CardRecord } from "@/lib/schema";
import { TEMPLATES } from "@/lib/templates";
import { buildVCard } from "@/lib/vcard";

const { renderQrCanvasMock } = vi.hoisted(() => ({
  renderQrCanvasMock: vi.fn(),
}));

vi.mock("@/lib/qr-renderer", () => ({
  renderQrCanvas: renderQrCanvasMock,
}));

const NOW = "2027-01-01T00:00:00.000Z";
const CARD_ID = "11111111-1111-4111-8111-111111111111";

const originalCreateObjectURL = Object.getOwnPropertyDescriptor(
  URL,
  "createObjectURL",
);
const originalRevokeObjectURL = Object.getOwnPropertyDescriptor(
  URL,
  "revokeObjectURL",
);

function restoreUrlStubs(): void {
  if (originalCreateObjectURL) {
    Object.defineProperty(URL, "createObjectURL", originalCreateObjectURL);
  } else {
    Reflect.deleteProperty(URL, "createObjectURL");
  }
  if (originalRevokeObjectURL) {
    Object.defineProperty(URL, "revokeObjectURL", originalRevokeObjectURL);
  } else {
    Reflect.deleteProperty(URL, "revokeObjectURL");
  }
}

function makeCard(overrides: Partial<CardRecord> = {}): CardRecord {
  return {
    ...createDefaultCard({ id: CARD_ID, now: NOW }),
    fullName: "Ada Lovelace",
    phone: "+1 555 010 2000",
    ...overrides,
  };
}

function makeOverflowCard(): CardRecord {
  return makeCard({
    fullName: "A".repeat(120),
    organization: "B".repeat(120),
    jobTitle: "C".repeat(120),
    website: `https://example.com/${"d".repeat(2048 - 20)}`,
    address: "E".repeat(240),
    note: "F".repeat(200),
  });
}

function stubObjectUrls() {
  const createObjectURL = vi.fn(() => "blob:card-url");
  const revokeObjectURL = vi.fn();
  Object.defineProperty(URL, "createObjectURL", {
    configurable: true,
    writable: true,
    value: createObjectURL,
  });
  Object.defineProperty(URL, "revokeObjectURL", {
    configurable: true,
    writable: true,
    value: revokeObjectURL,
  });
  return { createObjectURL, revokeObjectURL };
}

interface FakeCanvasContext {
  fillStyle: string;
  fillRect: ReturnType<typeof vi.fn>;
  drawImage: ReturnType<typeof vi.fn>;
}

let renderedCanvas: HTMLCanvasElement;
let createdCanvasSize: { width: number; height: number } | null = null;
let fakeContext: FakeCanvasContext;
let contextToReturn: FakeCanvasContext | null = null;
let blobToReturn: Blob | null = null;
let blobError: Error | null = null;
let toBlobCalls = 0;
let toBlobType: string | null = null;

describe("renderCardPngBlob", () => {
  beforeEach(() => {
    renderQrCanvasMock.mockReset();
    renderedCanvas = document.createElement("canvas");
    renderedCanvas.dataset.qr = "export";
    renderQrCanvasMock.mockResolvedValue(ok(renderedCanvas));
    fakeContext = {
      fillStyle: "",
      fillRect: vi.fn(),
      drawImage: vi.fn(),
    };
    contextToReturn = fakeContext;
    blobToReturn = new Blob(["png"], { type: "image/png" });
    blobError = null;
    createdCanvasSize = null;
    toBlobCalls = 0;
    toBlobType = null;

    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(
      function (this: HTMLCanvasElement) {
        createdCanvasSize = { width: this.width, height: this.height };
        return contextToReturn as unknown as CanvasRenderingContext2D | null;
      } as unknown as HTMLCanvasElement["getContext"],
    );
    vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation(
      function (callback: BlobCallback, type?: string) {
        toBlobCalls += 1;
        toBlobType = type ?? null;
        if (blobError) {
          throw blobError;
        }
        callback(blobToReturn);
      } as unknown as HTMLCanvasElement["toBlob"],
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  // covers: AC-7
  it("renders a 1050 by 600 PNG with the QR code centered on the light card", async () => {
    const card = makeCard();

    const result = await renderCardPngBlob(card);

    expect(renderQrCanvasMock).toHaveBeenCalledTimes(1);
    const renderArgs = renderQrCanvasMock.mock.calls[0]?.[0];
    expect(renderArgs).toMatchObject({
      pixelScale: 1,
      template: TEMPLATES["minimal-light"],
      layout: {
        qrBoxPx: 504,
        qrOriginX: 273,
        qrOriginY: 48,
      },
    });
    expect(renderArgs.payload).toBe(buildVCard(card));

    expect(createdCanvasSize?.width).toBe(1050);
    expect(createdCanvasSize?.height).toBe(600);
    expect(fakeContext.fillStyle).toBe("#FFFFFF");
    expect(fakeContext.fillRect).toHaveBeenCalledWith(0, 0, 1050, 600);
    expect(fakeContext.drawImage).toHaveBeenCalledWith(
      renderedCanvas,
      273,
      48,
      504,
      504,
    );
    expect(toBlobCalls).toBe(1);
    expect(toBlobType).toBe("image/png");

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.blob).toBeInstanceOf(Blob);
      expect(result.data.filename).toBe("ada-lovelace-visiting-card.png");
      expect(result.data.width).toBe(1050);
      expect(result.data.height).toBe(600);
    }
  });

  // covers: AC-7
  it("returns validation_failed with field details and does not render a QR code", async () => {
    const result = await renderCardPngBlob(
      makeCard({
        fullName: "",
        phone: "",
        email: "not-an-email",
      }),
    );

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("validation_failed");
      expect(result.error.fields?.fullName).toEqual(["Name is required."]);
      expect(result.error.fields?.phone?.length).toBeGreaterThan(0);
      expect(result.error.fields?.email).toEqual([
        "Enter a valid email address.",
      ]);
      expect(JSON.stringify(result)).not.toContain("not-an-email");
    }
    expect(renderQrCanvasMock).not.toHaveBeenCalled();
  });

  // covers: AC-5, AC-7
  it("returns qr_capacity_exceeded with its safe message before rendering", async () => {
    const result = await renderCardPngBlob(makeOverflowCard());

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("qr_capacity_exceeded");
      expect(result.error.message).toBe(QR_CAPACITY_MESSAGE);
    }
    expect(renderQrCanvasMock).not.toHaveBeenCalled();
  });

  // covers: AC-7
  it("maps QR renderer failures to the safe export error message", async () => {
    for (const code of ["qr_load_failed", "qr_render_failed"] as const) {
      renderQrCanvasMock.mockResolvedValueOnce(
        err(code, "secret renderer detail"),
      );

      const result = await renderCardPngBlob(makeCard());

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.code).toBe(code);
        expect(result.error.message).toBe(EXPORT_ERROR_MESSAGE);
        expect(result.error.message).not.toContain("secret");
      }
    }
  });

  // covers: AC-7
  it("returns canvas_unavailable when the 2D context cannot be created", async () => {
    contextToReturn = null;

    const result = await renderCardPngBlob(makeCard());

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("canvas_unavailable");
      expect(result.error.message).toBe(EXPORT_ERROR_MESSAGE);
    }
    expect(fakeContext.fillRect).not.toHaveBeenCalled();
    expect(toBlobCalls).toBe(0);
  });

  // covers: AC-7
  it("returns canvas_unavailable when document is unavailable", async () => {
    vi.stubGlobal("document", undefined);

    const result = await renderCardPngBlob(makeCard());

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("canvas_unavailable");
      expect(result.error.message).toBe(EXPORT_ERROR_MESSAGE);
    }
  });

  // covers: AC-7
  it("returns blob_failed when the canvas produces no blob", async () => {
    blobToReturn = null;

    const result = await renderCardPngBlob(makeCard());

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("blob_failed");
      expect(result.error.message).toBe(EXPORT_ERROR_MESSAGE);
    }
    expect(toBlobCalls).toBe(1);
    expect(toBlobType).toBe("image/png");
  });

  // covers: AC-7
  it("returns a safe blob_failed error when PNG encoding throws", async () => {
    blobError = new Error("secret encoder detail");

    const result = await renderCardPngBlob(makeCard());

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("blob_failed");
      expect(result.error.message).toBe(EXPORT_ERROR_MESSAGE);
      expect(result.error.message).not.toContain("secret");
    }
  });
});

describe("triggerPngDownload", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
    restoreUrlStubs();
  });

  // covers: AC-7
  it("clicks a temporary download link and revokes the object URL after one second", () => {
    vi.useFakeTimers();
    const { createObjectURL, revokeObjectURL } = stubObjectUrls();
    const blob = new Blob(["png"], { type: "image/png" });
    let clickedHref: string | null = null;
    let clickedDownload: string | null = null;
    let clickedWhileAttached = false;
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(function (this: HTMLAnchorElement) {
        clickedHref = this.getAttribute("href");
        clickedDownload = this.getAttribute("download");
        clickedWhileAttached = document.body.contains(this);
      });

    triggerPngDownload(blob, "ada-lovelace-visiting-card.png");

    expect(createObjectURL).toHaveBeenCalledWith(blob);
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(clickedHref).toBe("blob:card-url");
    expect(clickedDownload).toBe("ada-lovelace-visiting-card.png");
    expect(clickedWhileAttached).toBe(true);
    expect(document.body.querySelector("a")).toBeNull();

    expect(revokeObjectURL).not.toHaveBeenCalled();
    vi.advanceTimersByTime(999);
    expect(revokeObjectURL).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:card-url");
  });

  // covers: AC-7
  it("honors a custom revoke delay", () => {
    vi.useFakeTimers();
    const { revokeObjectURL } = stubObjectUrls();
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});

    triggerPngDownload(
      new Blob(["png"], { type: "image/png" }),
      "card.png",
      25,
    );

    vi.advanceTimersByTime(24);
    expect(revokeObjectURL).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:card-url");
  });
});
