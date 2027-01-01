"use client";

import { useId } from "react";
import { Controller, type UseFormReturn } from "react-hook-form";
import { z } from "zod";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/cn";
import {
  CardExportSchema,
  DEFAULT_CARD_VALUES,
  type CardRecord,
} from "@/lib/schema";
import type { SaveStatus } from "@/stores/library-store";

export const CardContactFormSchema = CardExportSchema.pick({
  vcardVersion: true,
  fullName: true,
  phone: true,
  organization: true,
  jobTitle: true,
  email: true,
  website: true,
  address: true,
  note: true,
});

export type CardFormValues = z.infer<typeof CardContactFormSchema>;

export const CARD_FORM_FIELDS = [
  "vcardVersion",
  "fullName",
  "phone",
  "organization",
  "jobTitle",
  "email",
  "website",
  "address",
  "note",
] as const;

export type CardFormField = (typeof CARD_FORM_FIELDS)[number];

export const SAVE_STATUS_LABELS: Record<SaveStatus, string> = {
  loading: "Loading...",
  saving: "Saving...",
  saved: "Saved locally",
  memory: "Changes kept for this session",
  quota: "Storage full",
  unsaved: "Not saved",
  "read-only": "Read only",
};

const SAVE_STATUS_DOT: Record<SaveStatus, string> = {
  loading: "bg-accent",
  saving: "bg-accent",
  saved: "bg-success-ink",
  memory: "bg-warning-ink",
  quota: "bg-danger-text",
  unsaved: "bg-danger-text",
  "read-only": "bg-warning-ink",
};

export function isCardFormField(value: string): value is CardFormField {
  return (CARD_FORM_FIELDS as readonly string[]).includes(value);
}

export function createEmptyFormValues(): CardFormValues {
  return {
    vcardVersion: DEFAULT_CARD_VALUES.vcardVersion,
    fullName: DEFAULT_CARD_VALUES.fullName,
    phone: DEFAULT_CARD_VALUES.phone,
    organization: DEFAULT_CARD_VALUES.organization,
    jobTitle: DEFAULT_CARD_VALUES.jobTitle,
    email: DEFAULT_CARD_VALUES.email,
    website: DEFAULT_CARD_VALUES.website,
    address: DEFAULT_CARD_VALUES.address,
    note: DEFAULT_CARD_VALUES.note,
  };
}

export function cardToFormValues(
  card: Pick<CardRecord, CardFormField>,
): CardFormValues {
  return {
    vcardVersion: card.vcardVersion,
    fullName: card.fullName,
    phone: card.phone,
    organization: card.organization,
    jobTitle: card.jobTitle,
    email: card.email,
    website: card.website,
    address: card.address,
    note: card.note,
  };
}

export function normalizeFormValues(
  values: Partial<CardFormValues> | undefined,
): CardFormValues {
  const defaults = createEmptyFormValues();
  if (!values) {
    return defaults;
  }
  return {
    vcardVersion: values.vcardVersion ?? defaults.vcardVersion,
    fullName: values.fullName ?? defaults.fullName,
    phone: values.phone ?? defaults.phone,
    organization: values.organization ?? defaults.organization,
    jobTitle: values.jobTitle ?? defaults.jobTitle,
    email: values.email ?? defaults.email,
    website: values.website ?? defaults.website,
    address: values.address ?? defaults.address,
    note: values.note ?? defaults.note,
  };
}

export interface ContactFormProps {
  form: UseFormReturn<CardFormValues>;
  saveStatus: SaveStatus;
}

export function ContactForm({ form, saveStatus }: ContactFormProps) {
  const prefix = useId();
  const { errors } = form.formState;

  return (
    <form
      noValidate
      aria-label="Contact details"
      className="flex flex-col gap-4"
      onSubmit={(event) => event.preventDefault()}
    >
      <p
        aria-live="polite"
        className="flex items-center gap-2 px-1 text-helper text-ink-muted"
      >
        <span
          aria-hidden="true"
          className={cn(
            "size-2 shrink-0 rounded-pill",
            SAVE_STATUS_DOT[saveStatus],
          )}
        />
        {SAVE_STATUS_LABELS[saveStatus]}
      </p>

      <Card>
        <CardHeader>
          <CardTitle>Primary Contact</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <Field
            label="Full name"
            htmlFor={`${prefix}-fullName`}
            required
            error={errors.fullName?.message}
          >
            <Input
              id={`${prefix}-fullName`}
              autoComplete="name"
              placeholder="Ada Lovelace"
              {...form.register("fullName")}
            />
          </Field>
          <Field
            label="Phone"
            htmlFor={`${prefix}-phone`}
            required
            error={errors.phone?.message}
          >
            <Input
              id={`${prefix}-phone`}
              type="tel"
              autoComplete="tel"
              placeholder="+1 555 123 4567"
              {...form.register("phone")}
            />
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Optional details</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <Field
            label="Organization"
            htmlFor={`${prefix}-organization`}
            error={errors.organization?.message}
          >
            <Input
              id={`${prefix}-organization`}
              autoComplete="organization"
              placeholder="Analytical Engines"
              {...form.register("organization")}
            />
          </Field>
          <Field
            label="Job title"
            htmlFor={`${prefix}-jobTitle`}
            error={errors.jobTitle?.message}
          >
            <Input
              id={`${prefix}-jobTitle`}
              autoComplete="organization-title"
              placeholder="Mathematician"
              {...form.register("jobTitle")}
            />
          </Field>
          <Field
            label="Email"
            htmlFor={`${prefix}-email`}
            error={errors.email?.message}
          >
            <Input
              id={`${prefix}-email`}
              type="email"
              autoComplete="email"
              placeholder="ada@example.com"
              {...form.register("email")}
            />
          </Field>
          <Field
            label="Website"
            htmlFor={`${prefix}-website`}
            error={errors.website?.message}
          >
            <Input
              id={`${prefix}-website`}
              type="url"
              autoComplete="url"
              placeholder="example.com"
              {...form.register("website")}
            />
          </Field>
          <Field
            label="Address"
            htmlFor={`${prefix}-address`}
            error={errors.address?.message}
          >
            <Textarea
              id={`${prefix}-address`}
              autoComplete="street-address"
              placeholder="12 St James Square, London"
              {...form.register("address")}
            />
          </Field>
          <Field
            label="Note"
            htmlFor={`${prefix}-note`}
            error={errors.note?.message}
          >
            <Textarea
              id={`${prefix}-note`}
              autoComplete="off"
              placeholder="Short note for your saved contact"
              {...form.register("note")}
            />
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Card format</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <span
              id={`${prefix}-vcard-label`}
              className="text-label font-medium text-ink"
            >
              vCard version
            </span>
            <Controller
              control={form.control}
              name="vcardVersion"
              render={({ field }) => (
                <RadioGroup
                  variant="segmented"
                  name={field.name}
                  value={field.value}
                  onValueChange={field.onChange}
                  onBlur={field.onBlur}
                  aria-labelledby={`${prefix}-vcard-label`}
                  className="grid w-full grid-cols-2"
                >
                  <RadioGroupItem
                    value="3.0"
                    ref={field.value === "3.0" ? field.ref : undefined}
                  >
                    vCard 3.0
                  </RadioGroupItem>
                  <RadioGroupItem
                    value="4.0"
                    ref={field.value === "4.0" ? field.ref : undefined}
                  >
                    vCard 4.0
                  </RadioGroupItem>
                </RadioGroup>
              )}
            />
          </div>

          <dl className="grid gap-3 rounded-control border border-border bg-canvas p-3 sm:grid-cols-2">
            <div className="flex flex-col gap-0.5">
              <dt className="text-helper text-ink-muted">Card size</dt>
              <dd className="font-mono text-mono tabular-nums text-ink">
                US 3.5 x 2 in (88.9 x 50.8 mm)
              </dd>
            </div>
            <div className="flex flex-col gap-0.5">
              <dt className="text-helper text-ink-muted">Template</dt>
              <dd className="text-label text-ink">Minimal Light</dd>
            </div>
          </dl>
        </CardContent>
      </Card>
    </form>
  );
}
