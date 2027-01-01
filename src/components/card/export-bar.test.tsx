import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ExportBar } from "@/components/card/export-bar";

function renderBar(overrides: Partial<Parameters<typeof ExportBar>[0]> = {}) {
  const props = {
    hasHydrated: true,
    isExporting: false,
    readOnly: false,
    exportError: null,
    onDownload: vi.fn(),
    onReset: vi.fn(),
    ...overrides,
  };
  render(<ExportBar {...props} />);
  return props;
}

describe("ExportBar", () => {
  it("disables actions before hydration and while exporting", () => {
    renderBar({ hasHydrated: false });
    expect(screen.getByRole("button", { name: "Download PNG" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Reset" })).toBeDisabled();
  });

  it("shows the busy exporting state and blocks duplicate downloads", async () => {
    const user = userEvent.setup();
    const props = renderBar({ isExporting: true });
    const download = screen.getByRole("button", { name: "Exporting..." });
    expect(download).toBeDisabled();
    expect(download).toHaveAttribute("aria-busy", "true");
    await user.click(download);
    expect(props.onDownload).not.toHaveBeenCalled();
  });

  it("calls onDownload and disables Reset when read only", async () => {
    const user = userEvent.setup();
    const props = renderBar({ readOnly: true });
    await user.click(screen.getByRole("button", { name: "Download PNG" }));
    expect(props.onDownload).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Reset" })).toBeDisabled();
  });

  it("shows the safe export error as an alert", () => {
    renderBar({ exportError: "Could not create the PNG file. Try again." });
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Could not create the PNG file. Try again.",
    );
  });

  it("opens the reset dialog, cancels without resetting, and confirms reset", async () => {
    const user = userEvent.setup();
    const props = renderBar();

    await user.click(screen.getByRole("button", { name: "Reset" }));
    const dialog = await screen.findByRole("alertdialog");
    expect(dialog).toHaveTextContent("Reset this card?");
    expect(dialog).toHaveTextContent(
      "This clears all contact details and restores the default settings for this card.",
    );

    await user.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() => {
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    });
    expect(props.onReset).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Reset" })).toHaveFocus();

    await user.click(screen.getByRole("button", { name: "Reset" }));
    await screen.findByRole("alertdialog");
    await user.click(screen.getByRole("button", { name: "Reset card" }));
    expect(props.onReset).toHaveBeenCalledTimes(1);
    await waitFor(() => {
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    });
  });
});
