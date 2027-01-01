import { render, screen, within } from "@testing-library/react";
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

  it("renders clean non interactive editor and preview placeholders", () => {
    renderHome();

    expect(
      screen.getByRole("heading", { level: 2, name: "Card editor" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Contact details, presets, and branding controls will appear here in the next step.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByText("Live card preview")).toBeInTheDocument();
    expect(
      screen.getByText("US 3.5 x 2 in (88.9 x 50.8 mm)"),
    ).toBeInTheDocument();

    const main = screen.getByRole("main");
    expect(within(main).queryByRole("textbox")).not.toBeInTheDocument();
    expect(within(main).queryByRole("button")).not.toBeInTheDocument();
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
