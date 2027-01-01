import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import Home from "@/app/page";
import { ThemeProvider } from "@/components/theme/theme-provider";

function renderHome() {
  return render(
    <ThemeProvider>
      <Home />
    </ThemeProvider>,
  );
}

describe("Home", () => {
  it("renders exactly one h1 named QR Visiting Card", () => {
    renderHome();

    const headings = screen.getAllByRole("heading", { level: 1 });
    expect(headings).toHaveLength(1);
    expect(headings[0]).toHaveTextContent("QR Visiting Card");
  });

  it("renders the core card generator form, preview, and actions", async () => {
    renderHome();

    expect(
      screen.getByRole("heading", { level: 2, name: "Primary Contact" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 2, name: "Optional details" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 2, name: "Card format" }),
    ).toBeInTheDocument();

    expect(screen.getByLabelText(/Full name/)).toBeRequired();
    expect(screen.getByLabelText(/Phone/)).toBeRequired();
    expect(screen.getByLabelText(/Organization/)).toBeInTheDocument();
    expect(screen.getByLabelText(/Job title/)).toBeInTheDocument();
    expect(screen.getByLabelText(/Email/)).toBeInTheDocument();
    expect(screen.getByLabelText(/Website/)).toBeInTheDocument();
    expect(screen.getByLabelText(/Address/)).toBeInTheDocument();
    expect(screen.getByLabelText(/Note/)).toBeInTheDocument();
    expect(
      screen.getByRole("radiogroup", { name: "vCard version" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "vCard 3.0" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "vCard 4.0" })).not.toBeChecked();

    expect(screen.getByText("Live card preview")).toBeInTheDocument();
    expect(
      screen.getAllByText("US 3.5 x 2 in (88.9 x 50.8 mm)").length,
    ).toBeGreaterThan(0);
    expect(screen.getByText("Minimal Light")).toBeInTheDocument();
    expect(
      screen.getByText(
        "Enter your name and phone number to generate your QR card.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Download PNG" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Reset" })).toBeDisabled();
    expect(
      screen.queryByText(
        "Contact details, presets, and branding controls will appear here in the next step.",
      ),
    ).not.toBeInTheDocument();

    expect(await screen.findByText("Saved locally")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Download PNG" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Reset" })).toBeEnabled();
  });

  it("omits the privacy link and renders skip link, main, and footer", () => {
    renderHome();

    expect(
      screen.getByRole("link", { name: "Skip to main content" }),
    ).toHaveAttribute("href", "#main-content");
    const main = screen.getByRole("main");
    expect(main).toHaveAttribute("id", "main-content");
    expect(main).toHaveAttribute("tabindex", "-1");
    expect(
      screen.getByText(
        /Runs in your browser with zero external requests after page load/,
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "Privacy" }),
    ).not.toBeInTheDocument();
  });

  it("exposes Edit and Preview tabs for mobile single mount switching", () => {
    renderHome();
    expect(
      screen.getByRole("tablist", { name: "Workspace view" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Edit" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Preview" })).toBeInTheDocument();
  });
});
