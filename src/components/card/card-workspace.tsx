"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";
import { useStore } from "zustand";
import { useShallow } from "zustand/react/shallow";
import {
  CardContactFormSchema,
  ContactForm,
  cardToFormValues,
  createEmptyFormValues,
  isCardFormField,
  normalizeFormValues,
  type CardFormField,
  type CardFormValues,
} from "@/components/card/contact-form";
import { CardPreview } from "@/components/card/card-preview";
import { ExportBar } from "@/components/card/export-bar";
import { StorageNotices } from "@/components/card/storage-notices";
import {
  WorkspaceShell,
  type WorkspaceTab,
} from "@/components/layout/workspace-shell";
import {
  EXPORT_ERROR_MESSAGE,
  prepareCardExport,
  renderPreparedCardPngBlob,
  triggerPngDownload,
} from "@/lib/export-png";
import { computeQrLayout } from "@/lib/qr-layout";
import {
  createDefaultCard,
  validateCardForExport,
  type CardRecord,
} from "@/lib/schema";
import { buildVCard } from "@/lib/vcard";
import { createLibraryStore } from "@/stores/library-store";

const FALLBACK_CARD: CardRecord = createDefaultCard({
  id: "00000000-0000-4000-8000-000000000000",
  now: "2027-01-01T00:00:00.000Z",
});

const FOCUS_ORDER: CardFormField[] = [
  "fullName",
  "phone",
  "organization",
  "jobTitle",
  "email",
  "website",
  "address",
  "note",
  "vcardVersion",
];

const EMPTY_PREVIEW = {
  state: "empty" as const,
  payload: null,
  layout: null,
  overflowMessage: null,
};

export function CardWorkspace() {
  const [store] = useState(() => createLibraryStore());
  const {
    activeCard,
    hasHydrated,
    saveStatus,
    warnings,
    storeNotice,
    readOnly,
    readOnlyReason,
    externalChangePending,
    isExporting,
    exportError,
    dismissedWarningCodes,
  } = useStore(
    store,
    useShallow((state) => ({
      activeCard: state.activeCard,
      hasHydrated: state.hasHydrated,
      saveStatus: state.saveStatus,
      warnings: state.warnings,
      storeNotice: state.storeNotice,
      readOnly: state.readOnly,
      readOnlyReason: state.readOnlyReason,
      externalChangePending: state.externalChangePending,
      isExporting: state.isExporting,
      exportError: state.exportError,
      dismissedWarningCodes: state.dismissedWarningCodes,
    })),
  );

  const [tab, setTab] = useState<WorkspaceTab>("edit");
  const [previewRetryToken, setPreviewRetryToken] = useState(0);
  const [previewRenderFailed, setPreviewRenderFailed] = useState(false);
  const [pendingFocusField, setPendingFocusField] =
    useState<CardFormField | null>(null);

  const [defaultFormValues] = useState(createEmptyFormValues);
  const form = useForm<CardFormValues>({
    mode: "onTouched",
    resolver: zodResolver(CardContactFormSchema),
    defaultValues: defaultFormValues,
  });

  const watchedValues = useWatch({ control: form.control });
  const formValues = useMemo(
    () => normalizeFormValues(watchedValues),
    [watchedValues],
  );

  const applyFieldErrors = useCallback(
    (fields: Record<string, string[]>) => {
      for (const [field, messages] of Object.entries(fields)) {
        if (!isCardFormField(field)) {
          continue;
        }
        form.setError(field, {
          type: "server",
          message: messages[0] ?? "Check this field.",
        });
      }
    },
    [form],
  );

  useEffect(() => {
    const unsubscribe = store.getState().subscribeExternal();
    let active = true;
    void store
      .getState()
      .hydrate()
      .then(() => {
        if (!active) {
          return;
        }
        const card = store.getState().activeCard;
        if (card) {
          form.reset(cardToFormValues(card));
          form.clearErrors();
        }
      });
    return () => {
      active = false;
      unsubscribe();
      store.getState().cancelPendingSave();
    };
  }, [form, store]);

  useEffect(() => {
    // react-hook-form's documented subscription pattern; the lint rule flags
    // form.watch inside effects even though this is the intended usage.
    // eslint-disable-next-line react-hooks/incompatible-library
    const subscription = form.watch((values, info) => {
      if (info.type !== "change") {
        return;
      }
      const current = store.getState();
      if (!current.hasHydrated || current.readOnly) {
        return;
      }
      if (current.exportError !== null) {
        current.setExportError(null);
      }
      const merged = normalizeFormValues({
        ...form.getValues(),
        ...(values as Partial<CardFormValues>),
      });
      current.scheduleSave(merged, { onValidationError: applyFieldErrors });
    });
    return () => subscription.unsubscribe();
  }, [applyFieldErrors, form, store]);

  useEffect(() => {
    if (tab !== "edit" || pendingFocusField === null) {
      return;
    }
    form.setFocus(pendingFocusField);
    setPendingFocusField(null);
  }, [form, pendingFocusField, tab]);

  useEffect(() => {
    const flush = () => {
      void store.getState().flushSave();
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        flush();
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("pagehide", flush);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("pagehide", flush);
    };
  }, [store]);

  const candidateCard = useMemo<CardRecord>(
    () => ({
      ...(activeCard ?? FALLBACK_CARD),
      ...formValues,
    }),
    [activeCard, formValues],
  );

  const validatedCard = useMemo(() => {
    const result = validateCardForExport(candidateCard);
    return result.ok ? result.data : null;
  }, [candidateCard]);

  const payload = useMemo(
    () => (validatedCard ? buildVCard(validatedCard) : null),
    [validatedCard],
  );

  const layoutResult = useMemo(
    () =>
      payload !== null
        ? computeQrLayout(payload, { logoId: null, cardSize: "us" })
        : null,
    [payload],
  );

  const preview = useMemo(() => {
    if (payload === null) {
      return EMPTY_PREVIEW;
    }
    if (!layoutResult) {
      return EMPTY_PREVIEW;
    }
    if (!layoutResult.ok) {
      return {
        state: "overflow" as const,
        payload: null,
        layout: null,
        overflowMessage: layoutResult.error.message,
      };
    }
    return {
      state: "ready" as const,
      payload,
      layout: layoutResult.data,
      overflowMessage: null,
    };
  }, [layoutResult, payload]);

  const handleReset = useCallback(async () => {
    const resetCard = await store.getState().resetActiveCard();
    if (resetCard) {
      form.reset(cardToFormValues(resetCard));
      form.clearErrors();
    }
  }, [form, store]);

  const handleReloadLatest = useCallback(async () => {
    const card = await store.getState().reloadExternal();
    if (card) {
      form.reset(cardToFormValues(card));
      form.clearErrors();
    }
  }, [form, store]);

  const handleKeepEditing = useCallback(() => {
    store.getState().clearExternalChange();
  }, [store]);

  const handleDownload = useCallback(async () => {
    const current = store.getState();
    if (!current.hasHydrated || current.isExporting) {
      return;
    }

    const latestValues = normalizeFormValues(form.getValues());
    const baseCard = current.activeCard ?? FALLBACK_CARD;
    const candidate: CardRecord = { ...baseCard, ...latestValues };
    const prepared = prepareCardExport(candidate);

    if (!prepared.ok) {
      if (prepared.error.code === "validation_failed") {
        store.getState().setExportError(null);
        await form.trigger();
        const fields = prepared.error.fields ?? {};
        const firstInvalid =
          FOCUS_ORDER.find((field) => (fields[field]?.length ?? 0) > 0) ??
          FOCUS_ORDER.find((field) => Boolean(form.getFieldState(field).error));
        setTab("edit");
        if (firstInvalid) {
          setPendingFocusField(firstInvalid);
        }
        return;
      }
      const safeMessage =
        prepared.error.code === "qr_capacity_exceeded" ||
        prepared.error.code === "empty_payload"
          ? prepared.error.message
          : EXPORT_ERROR_MESSAGE;
      store.getState().setExportError(safeMessage);
      return;
    }

    if (previewRenderFailed) {
      setPreviewRetryToken((value) => value + 1);
    }
    store.getState().setExporting(true);
    store.getState().setExportError(null);

    try {
      const result = await renderPreparedCardPngBlob(prepared.data);
      if (result.ok) {
        triggerPngDownload(result.data.blob, result.data.filename, 1000);
        return;
      }
      const safeMessage =
        result.error.code === "qr_capacity_exceeded" ||
        result.error.code === "empty_payload"
          ? result.error.message
          : EXPORT_ERROR_MESSAGE;
      store.getState().setExportError(safeMessage);
    } finally {
      store.getState().setExporting(false);
    }
  }, [form, previewRenderFailed, store]);

  return (
    <WorkspaceShell
      headingAs="h1"
      tab={tab}
      onTabChange={setTab}
      editorSlot={
        <div className="flex flex-col gap-4">
          <StorageNotices
            warnings={warnings}
            storeNotice={storeNotice}
            dismissedWarningCodes={dismissedWarningCodes}
            readOnly={readOnly}
            readOnlyReason={readOnlyReason}
            externalChangePending={externalChangePending}
            onDismiss={(code) => store.getState().dismissNotice(code)}
            onReloadLatest={handleReloadLatest}
            onKeepEditing={handleKeepEditing}
          />
          <ContactForm form={form} saveStatus={saveStatus} />
        </div>
      }
      previewSlot={
        <CardPreview
          state={preview.state}
          payload={preview.payload}
          layout={preview.layout}
          overflowMessage={preview.overflowMessage}
          retryToken={previewRetryToken}
          onRenderErrorChange={setPreviewRenderFailed}
        />
      }
      exportBarSlot={
        <ExportBar
          hasHydrated={hasHydrated}
          isExporting={isExporting}
          readOnly={readOnly}
          exportError={exportError}
          onDownload={() => {
            void handleDownload();
          }}
          onReset={handleReset}
        />
      }
    />
  );
}
