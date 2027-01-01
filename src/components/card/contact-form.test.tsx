import { zodResolver } from "@hookform/resolvers/zod";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useForm } from "react-hook-form";
import { describe, expect, it } from "vitest";
import {
  CardContactFormSchema,
  ContactForm,
  SAVE_STATUS_LABELS,
  createEmptyFormValues,
  type CardFormValues,
} from "@/components/card/contact-form";
import type { SaveStatus } from "@/stores/library-store";

function ContactFormHarness({ saveStatus }: { saveStatus: SaveStatus }) {
  const form = useForm<CardFormValues>({
    mode: "onTouched",
    resolver: zodResolver(CardContactFormSchema),
    defaultValues: createEmptyFormValues(),
  });
  return <ContactForm form={form} saveStatus={saveStatus} />;
}

describe("ContactForm", () => {
  it("renders the three cards, all contact fields, format summary, and save status", () => {
    render(<ContactFormHarness saveStatus="saved" />);

    expect(
      screen.getByRole("heading", { level: 2, name: "Primary Contact" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 2, name: "Optional details" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 2, name: "Card format" }),
    ).toBeInTheDocument();

    expect(screen.getByLabelText(/Full name/)).toHaveAttribute(
      "autocomplete",
      "name",
    );
    expect(screen.getByLabelText(/Phone/)).toHaveAttribute("type", "tel");
    expect(screen.getByLabelText(/Phone/)).toHaveAttribute(
      "autocomplete",
      "tel",
    );
    expect(screen.getByLabelText(/Organization/)).toHaveAttribute(
      "autocomplete",
      "organization",
    );
    expect(screen.getByLabelText(/Job title/)).toHaveAttribute(
      "autocomplete",
      "organization-title",
    );
    expect(screen.getByLabelText(/Email/)).toHaveAttribute(
      "autocomplete",
      "email",
    );
    expect(screen.getByLabelText(/Website/)).toHaveAttribute(
      "autocomplete",
      "url",
    );
    expect(screen.getByLabelText(/Address/)).toHaveAttribute(
      "autocomplete",
      "street-address",
    );
    expect(screen.getByLabelText(/Note/)).toHaveAttribute(
      "autocomplete",
      "off",
    );

    for (const input of screen.getAllByRole("textbox")) {
      expect(input).not.toHaveAttribute("maxlength");
    }

    expect(
      screen.getByRole("radiogroup", { name: "vCard version" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "vCard 3.0" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "vCard 4.0" })).not.toBeChecked();
    expect(
      screen.getByText("US 3.5 x 2 in (88.9 x 50.8 mm)"),
    ).toBeInTheDocument();
    expect(screen.getByText("Minimal Light")).toBeInTheDocument();
    expect(screen.getByText("Saved locally")).toBeInTheDocument();
    expect(screen.getByText("Saved locally")).toHaveAttribute(
      "aria-live",
      "polite",
    );
  });

  it.each(Object.entries(SAVE_STATUS_LABELS))(
    "shows the %s save status label",
    (status, label) => {
      render(<ContactFormHarness saveStatus={status as SaveStatus} />);
      expect(screen.getByText(label)).toBeInTheDocument();
    },
  );

  it("validates on blur, shows inline errors, and clears them when fixed", async () => {
    const user = userEvent.setup();
    render(<ContactFormHarness saveStatus="saved" />);

    const nameInput = screen.getByLabelText(/Full name/);
    await user.click(nameInput);
    await user.tab();
    await waitFor(() => {
      expect(screen.getByText("Name is required.")).toBeInTheDocument();
    });
    expect(nameInput).toHaveAttribute("aria-invalid", "true");

    await user.type(nameInput, "Ada Lovelace");
    await waitFor(() => {
      expect(screen.queryByText("Name is required.")).not.toBeInTheDocument();
    });
    expect(nameInput).not.toHaveAttribute("aria-invalid", "true");
  });

  it("supports keyboard arrow selection in the segmented vCard radio group", async () => {
    const user = userEvent.setup();
    render(<ContactFormHarness saveStatus="saved" />);

    const radio30 = screen.getByRole("radio", { name: "vCard 3.0" });
    const radio40 = screen.getByRole("radio", { name: "vCard 4.0" });
    radio30.focus();
    await user.keyboard("{ArrowRight}");
    await waitFor(() => {
      expect(radio40).toBeChecked();
    });
    expect(radio30).not.toBeChecked();

    await user.keyboard("{ArrowLeft}");
    await waitFor(() => {
      expect(radio30).toBeChecked();
    });
  });
});
