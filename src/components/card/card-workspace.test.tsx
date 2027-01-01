import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CardWorkspace } from "@/components/card/card-workspace";
import { DENSITY_WARNING_MESSAGE } from "@/components/card/card-preview";
import { ThemeProvider } from "@/components/theme/theme-provider";
import type { ExportError, ExportPngData } from "@/lib/export-png";
import { err, ok, type Result } from "@/lib/result";
import { CARD_FIELD_LIMITS, CARD_KEY_PREFIX } from "@/lib/schema";

const { renderQrCanvasMock, renderCardPngBlobMock, triggerPngDownloadMock } =
  vi.hoisted(() => ({
    renderQrCanvasMock: vi.fn(),
    renderCardPngBlobMock: vi.fn(),
    triggerPngDownloadMock: vi.fn(),
  }));

vi.mock("@/lib/qr-renderer", () => ({
  QR_RENDER_ERROR_MESSAGE: "Could not render the QR preview. Try again.",
  renderQrCanvas: renderQrCanvasMock,
}));

vi.mock("@/lib/export-png", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/export-png")>();
  return {
    ...actual,
    renderPreparedCardPngBlob: renderCardPngBlobMock,
    triggerPngDownload: triggerPngDownloadMock,
  };
});

function makeCanvas(token: string): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.dataset.token = token;
  return canvas;
}

async function waitForHydration() {
  await waitFor(() => {
    expect(screen.getByRole("button", { name: "Download PNG" })).toBeEnabled();
  });
  await screen.findByText("Saved locally");
}

function renderWorkspace() {
  return render(
    <ThemeProvider>
      <CardWorkspace />
    </ThemeProvider>,
  );
}

function fillRequiredFields() {
  fireEvent.change(screen.getByLabelText(/Full name/), {
    target: { value: "Ada Lovelace" },
  });
  fireEvent.change(screen.getByLabelText(/Phone/), {
    target: { value: "+1 555 010 2000" },
  });
}

describe("CardWorkspace", () => {
  beforeEach(() => {
    window.localStorage.clear();
    renderQrCanvasMock.mockReset();
    renderCardPngBlobMock.mockReset();
    triggerPngDownloadMock.mockReset();
    renderQrCanvasMock.mockResolvedValue(ok(makeCanvas("preview")));
    renderCardPngBlobMock.mockResolvedValue(
      ok({
        blob: new Blob(["png"], { type: "image/png" }),
        filename: "ada-lovelace-visiting-card.png",
        width: 1050,
        height: 600,
      }),
    );
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("hydrates, autosaves edits, renders the live preview, and restores after remount", async () => {
    const first = renderWorkspace();
    await waitForHydration();

    expect(
      screen.getByText(
        "Enter your name and phone number to generate your QR card.",
      ),
    ).toBeInTheDocument();
    expect(renderQrCanvasMock).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/Full name/), {
      target: { value: "Ada Lovelace" },
    });
    expect(screen.getByText("Saving...")).toBeInTheDocument();
    expect(renderQrCanvasMock).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/Phone/), {
      target: { value: "+1 555 010 2000" },
    });
    await waitFor(() => {
      expect(renderQrCanvasMock).toHaveBeenCalled();
    });
    const host = await screen.findByRole("img", { name: "QR code preview" });
    await waitFor(() => {
      expect(host.querySelector("canvas")?.dataset.token).toBe("preview");
    });
    await screen.findByText("Saved locally");

    first.unmount();
    renderWorkspace();
    await waitForHydration();
    expect(screen.getByLabelText(/Full name/)).toHaveValue("Ada Lovelace");
    expect(screen.getByLabelText(/Phone/)).toHaveValue("+1 555 010 2000");
  });

  it("validates on Download PNG, focuses the first invalid field, and switches mobile tab back to Edit", async () => {
    const user = userEvent.setup();
    renderWorkspace();
    await waitForHydration();

    await user.click(screen.getByRole("tab", { name: "Preview" }));
    expect(screen.getByRole("tab", { name: "Preview" })).toHaveAttribute(
      "aria-selected",
      "true",
    );

    await user.click(screen.getByRole("button", { name: "Download PNG" }));

    await waitFor(() => {
      expect(screen.getByRole("tab", { name: "Edit" })).toHaveAttribute(
        "aria-selected",
        "true",
      );
    });
    await waitFor(() => {
      expect(screen.getByLabelText(/Full name/)).toHaveFocus();
    });
    expect(screen.getByText("Name is required.")).toBeInTheDocument();
    expect(renderCardPngBlobMock).not.toHaveBeenCalled();
    expect(triggerPngDownloadMock).not.toHaveBeenCalled();
  });

  it("forwards server field validation errors into the form", async () => {
    renderWorkspace();
    await waitForHydration();
    fillRequiredFields();

    fireEvent.change(screen.getByLabelText(/Organization/), {
      target: { value: "A".repeat(CARD_FIELD_LIMITS.organization + 1) },
    });

    expect(
      await screen.findByText(
        `Organization must be ${CARD_FIELD_LIMITS.organization} characters or fewer.`,
      ),
    ).toBeInTheDocument();
  });

  it("cancels Reset without changing data and confirms Reset to restore defaults", async () => {
    const user = userEvent.setup();
    renderWorkspace();
    await waitForHydration();
    fillRequiredFields();
    await screen.findByText("Saved locally");

    await user.click(screen.getByRole("button", { name: "Reset" }));
    await screen.findByRole("alertdialog");
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() => {
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    });
    expect(screen.getByLabelText(/Full name/)).toHaveValue("Ada Lovelace");
    expect(screen.getByLabelText(/Phone/)).toHaveValue("+1 555 010 2000");

    await user.click(screen.getByRole("button", { name: "Reset" }));
    await screen.findByRole("alertdialog");
    await user.click(screen.getByRole("button", { name: "Reset card" }));

    await waitFor(() => {
      expect(screen.getByLabelText(/Full name/)).toHaveValue("");
    });
    expect(screen.getByLabelText(/Phone/)).toHaveValue("");
    expect(
      screen.getByText(
        "Enter your name and phone number to generate your QR card.",
      ),
    ).toBeInTheDocument();
    await screen.findByText("Saved locally");
  });

  it("runs one PNG export at a time and triggers the download on success", async () => {
    const user = userEvent.setup();
    let resolveExport:
      ((value: Result<ExportPngData, ExportError>) => void) | undefined;
    renderCardPngBlobMock.mockImplementationOnce(
      () =>
        new Promise<Result<ExportPngData, ExportError>>((resolve) => {
          resolveExport = resolve;
        }),
    );
    renderWorkspace();
    await waitForHydration();
    fillRequiredFields();
    await waitFor(() => {
      expect(renderQrCanvasMock).toHaveBeenCalled();
    });

    await user.click(screen.getByRole("button", { name: "Download PNG" }));
    const busy = await screen.findByRole("button", { name: "Exporting..." });
    expect(busy).toBeDisabled();
    await user.click(busy);
    expect(renderCardPngBlobMock).toHaveBeenCalledTimes(1);

    resolveExport?.(
      ok({
        blob: new Blob(["png"], { type: "image/png" }),
        filename: "ada-lovelace-visiting-card.png",
        width: 1050,
        height: 600,
      }),
    );

    await waitFor(() => {
      expect(triggerPngDownloadMock).toHaveBeenCalledTimes(1);
    });
    expect(triggerPngDownloadMock.mock.calls[0]?.[1]).toBe(
      "ada-lovelace-visiting-card.png",
    );
    await screen.findByRole("button", { name: "Download PNG" });
  });

  it("shows only the safe generic error when PNG export fails", async () => {
    const user = userEvent.setup();
    renderCardPngBlobMock.mockResolvedValueOnce(
      err("qr_render_failed", "secret raw failure detail"),
    );
    renderWorkspace();
    await waitForHydration();
    fillRequiredFields();
    await waitFor(() => {
      expect(renderQrCanvasMock).toHaveBeenCalled();
    });

    await user.click(screen.getByRole("button", { name: "Download PNG" }));

    expect(
      await screen.findByText("Could not create the PNG file. Try again."),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("secret raw failure detail"),
    ).not.toBeInTheDocument();
    expect(triggerPngDownloadMock).not.toHaveBeenCalled();
  });

  it("clears a stale export error when the card is edited", async () => {
    const user = userEvent.setup();
    renderCardPngBlobMock.mockResolvedValueOnce(
      err("qr_render_failed", "secret raw failure detail"),
    );
    renderWorkspace();
    await waitForHydration();
    fillRequiredFields();
    await waitFor(() => {
      expect(renderQrCanvasMock).toHaveBeenCalled();
    });

    await user.click(screen.getByRole("button", { name: "Download PNG" }));
    expect(
      await screen.findByText("Could not create the PNG file. Try again."),
    ).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Full name/), {
      target: { value: "Ada Byron" },
    });

    await waitFor(() => {
      expect(
        screen.queryByText("Could not create the PNG file. Try again."),
      ).not.toBeInTheDocument();
    });
  });

  it("retries a failed preview when exporting and leaves a healthy preview alone", async () => {
    const user = userEvent.setup();
    renderQrCanvasMock
      .mockResolvedValueOnce(err("qr_render_failed", "raw preview failure"))
      .mockResolvedValueOnce(ok(makeCanvas("recovered")));
    renderWorkspace();
    await waitForHydration();
    fillRequiredFields();

    expect(
      await screen.findByText("Could not render the QR preview. Try again."),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Download PNG" }));
    await waitFor(() => {
      expect(triggerPngDownloadMock).toHaveBeenCalledTimes(1);
    });
    const host = await screen.findByRole("img", { name: "QR code preview" });
    await waitFor(() => {
      expect(host.querySelector("canvas")?.dataset.token).toBe("recovered");
    });
    const callsAfterRecovery = renderQrCanvasMock.mock.calls.length;

    await user.click(screen.getByRole("button", { name: "Download PNG" }));
    await waitFor(() => {
      expect(triggerPngDownloadMock).toHaveBeenCalledTimes(2);
    });
    expect(renderQrCanvasMock).toHaveBeenCalledTimes(callsAfterRecovery);
  });

  it("blocks preview and export cleanly when contact details overflow QR capacity", async () => {
    const user = userEvent.setup();
    renderWorkspace();
    await waitForHydration();

    fireEvent.change(screen.getByLabelText(/Full name/), {
      target: { value: "A".repeat(120) },
    });
    fireEvent.change(screen.getByLabelText(/Phone/), {
      target: { value: "+1 555 010 2000" },
    });
    fireEvent.change(screen.getByLabelText(/Organization/), {
      target: { value: "B".repeat(120) },
    });
    fireEvent.change(screen.getByLabelText(/Job title/), {
      target: { value: "C".repeat(120) },
    });
    fireEvent.change(screen.getByLabelText(/Website/), {
      target: { value: `https://example.com/${"d".repeat(2048 - 20)}` },
    });
    fireEvent.change(screen.getByLabelText(/Address/), {
      target: { value: "E".repeat(240) },
    });
    fireEvent.change(screen.getByLabelText(/Note/), {
      target: { value: "F".repeat(200) },
    });

    expect(
      await screen.findAllByText(
        "Contact details exceed QR code capacity. Shorten optional fields or links.",
      ),
    ).not.toHaveLength(0);
    expect(
      screen.queryByRole("img", { name: "QR code preview" }),
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Download PNG" }));
    expect(renderCardPngBlobMock).not.toHaveBeenCalled();
    expect(
      screen.getAllByText(
        "Contact details exceed QR code capacity. Shorten optional fields or links.",
      ).length,
    ).toBeGreaterThan(0);
  });

  // covers: AC-5
  it("shows the density warning without blocking preview or PNG export", async () => {
    const user = userEvent.setup();
    renderWorkspace();
    await waitForHydration();

    fireEvent.change(screen.getByLabelText(/Full name/), {
      target: { value: "Ada Lovelace" },
    });
    fireEvent.change(screen.getByLabelText(/Phone/), {
      target: { value: "+1 555 010 2000" },
    });
    fireEvent.change(screen.getByLabelText(/Address/), {
      target: { value: "E".repeat(240) },
    });
    fireEvent.change(screen.getByLabelText(/Note/), {
      target: { value: "F".repeat(200) },
    });

    expect(
      await screen.findByText(DENSITY_WARNING_MESSAGE),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("img", { name: "QR code preview" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(
        "Contact details exceed QR code capacity. Shorten optional fields or links.",
      ),
    ).not.toBeInTheDocument();

    const download = screen.getByRole("button", { name: "Download PNG" });
    expect(download).toBeEnabled();
    await user.click(download);
    await waitFor(() => {
      expect(triggerPngDownloadMock).toHaveBeenCalledTimes(1);
    });
  });

  // covers: AC-9
  it("flushes pending edits on pagehide and only when visibility becomes hidden", async () => {
    renderWorkspace();
    await waitForHydration();
    const setItemSpy = vi.spyOn(Storage.prototype, "setItem");
    const visibilitySpy = vi.spyOn(document, "visibilityState", "get");
    try {
      fireEvent.change(screen.getByLabelText(/Full name/), {
        target: { value: "Ada Lovelace" },
      });
      window.dispatchEvent(new Event("pagehide"));
      expect(setItemSpy).toHaveBeenCalledWith(
        expect.stringContaining(CARD_KEY_PREFIX),
        expect.stringContaining("Ada Lovelace"),
      );
      await screen.findByText("Saved locally");

      setItemSpy.mockClear();
      fireEvent.change(screen.getByLabelText(/Phone/), {
        target: { value: "+1 555 010 2000" },
      });
      visibilitySpy.mockReturnValue("visible");
      document.dispatchEvent(new Event("visibilitychange"));
      expect(setItemSpy).not.toHaveBeenCalled();

      visibilitySpy.mockReturnValue("hidden");
      document.dispatchEvent(new Event("visibilitychange"));
      expect(setItemSpy).toHaveBeenCalledWith(
        expect.stringContaining(CARD_KEY_PREFIX),
        expect.stringContaining("+1 555 010 2000"),
      );
      await screen.findByText("Saved locally");
    } finally {
      visibilitySpy.mockRestore();
      setItemSpy.mockRestore();
    }
  });
});
