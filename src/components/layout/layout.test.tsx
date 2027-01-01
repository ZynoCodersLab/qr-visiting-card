import { fireEvent, render, screen } from "@testing-library/react";
import { useEffect } from "react";
import { describe, expect, it, vi } from "vitest";
import NotFound from "@/app/not-found";
import { AppFooter } from "@/components/layout/app-footer";
import { AppHeader } from "@/components/layout/app-header";
import { WorkspaceShell } from "@/components/layout/workspace-shell";
import { ThemeProvider } from "@/components/theme/theme-provider";

describe("WorkspaceShell", () => {
  it("mounts editor and preview slots once and omits export bar when absent", () => {
    render(
      <ThemeProvider>
        <WorkspaceShell
          headingAs="h1"
          editorSlot={<div data-testid="editor-slot">Editor content</div>}
          previewSlot={<div data-testid="preview-slot">Preview content</div>}
        />
      </ThemeProvider>,
    );

    expect(screen.getAllByTestId("editor-slot")).toHaveLength(1);
    expect(screen.getAllByTestId("preview-slot")).toHaveLength(1);
    expect(screen.queryByTestId("export-slot")).not.toBeInTheDocument();

    const stage = screen.getByTestId("preview-slot").closest(".bg-dot-grid");
    expect(stage).toBeInTheDocument();
    expect(stage).toHaveClass("bg-dot-grid");

    expect(screen.getByRole("main")).toHaveAttribute("id", "main-content");
    expect(
      document.querySelector(".lg\\:grid-cols-\\[440px_minmax\\(0\\,1fr\\)\\]"),
    ).toBeInTheDocument();
    expect(document.querySelector(".lg\\:sticky")).toBeInTheDocument();
  });

  it("renders one export bar slot only when provided", () => {
    render(
      <ThemeProvider>
        <WorkspaceShell
          editorSlot={<div>Editor content</div>}
          previewSlot={<div>Preview content</div>}
          exportBarSlot={<div data-testid="export-slot">Export actions</div>}
        />
      </ThemeProvider>,
    );

    expect(screen.getAllByTestId("export-slot")).toHaveLength(1);
    const wrapper = screen.getByTestId("export-slot").parentElement;
    expect(wrapper).toHaveClass("sticky", "bottom-0", "z-20", "lg:static");
    expect(wrapper?.className).toContain("env(safe-area-inset-bottom)");
  });

  it("switches single mounted tabs without remounting slots", () => {
    const onEditorMount = vi.fn();
    const onPreviewMount = vi.fn();
    function Slot({ onMount, label }: { onMount: () => void; label: string }) {
      useEffect(() => {
        onMount();
      }, [onMount]);
      return <div>{label}</div>;
    }

    render(
      <ThemeProvider>
        <WorkspaceShell
          editorSlot={<Slot label="Editor content" onMount={onEditorMount} />}
          previewSlot={
            <Slot label="Preview content" onMount={onPreviewMount} />
          }
        />
      </ThemeProvider>,
    );

    const previewTab = screen.getByRole("tab", { name: "Preview" });
    fireEvent.click(previewTab);
    expect(previewTab).toHaveAttribute("aria-selected", "true");
    expect(screen.getAllByText("Editor content")).toHaveLength(1);
    expect(screen.getAllByText("Preview content")).toHaveLength(1);
    expect(onEditorMount).toHaveBeenCalledTimes(1);
    expect(onPreviewMount).toHaveBeenCalledTimes(1);
  });
});

describe("AppHeader and AppFooter", () => {
  it("omits privacy link until privacyHref is provided", () => {
    const { rerender } = render(
      <ThemeProvider>
        <AppHeader />
        <AppFooter />
      </ThemeProvider>,
    );
    expect(
      screen.queryByRole("link", { name: "Privacy" }),
    ).not.toBeInTheDocument();
    expect(screen.getByText("QR Visiting Card").tagName).toBe("SPAN");

    rerender(
      <ThemeProvider>
        <AppHeader privacyHref="/privacy/" headingAs="h1" />
        <AppFooter privacyHref="/privacy/" />
      </ThemeProvider>,
    );
    expect(screen.getAllByRole("link", { name: "Privacy" })).toHaveLength(2);
    expect(
      screen.getByRole("heading", { level: 1, name: "QR Visiting Card" }),
    ).toBeInTheDocument();
  });
});

describe("NotFound", () => {
  it("renders one h1, shared header/footer, and a home button link", () => {
    render(
      <ThemeProvider>
        <NotFound />
      </ThemeProvider>,
    );

    const headings = screen.getAllByRole("heading", { level: 1 });
    expect(headings).toHaveLength(1);
    expect(headings[0]).toHaveTextContent("Page not found");
    expect(screen.getByText("404")).toBeInTheDocument();
    expect(
      screen.getByText("The page you are looking for does not exist."),
    ).toBeInTheDocument();
    const homeLink = screen.getByRole("link", { name: "Go to the home page" });
    expect(homeLink).toHaveAttribute("href", "/");
    expect(
      screen.queryByRole("link", { name: "Privacy" }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("main")).toHaveAttribute("id", "main-content");
  });
});
