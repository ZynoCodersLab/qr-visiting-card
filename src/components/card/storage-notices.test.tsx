import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  CARD_NOT_FOUND_MESSAGE,
  READ_ONLY_COPY,
  StorageNotices,
} from "@/components/card/storage-notices";
import type { StorageWarning } from "@/lib/result";

const baseProps = {
  warnings: [] as StorageWarning[],
  storeNotice: null as "card-not-found" | null,
  dismissedWarningCodes: [] as string[],
  readOnly: false,
  readOnlyReason: null as
    "future-index" | "future-card" | "future-version" | null,
  externalChangePending: false,
  onDismiss: vi.fn(),
  onReloadLatest: vi.fn(),
  onKeepEditing: vi.fn(),
};

function renderNotices(
  overrides: Partial<Parameters<typeof StorageNotices>[0]> = {},
) {
  const props = { ...baseProps, ...overrides };
  render(<StorageNotices {...props} />);
  return props;
}

describe("StorageNotices", () => {
  it("renders nothing when there are no notices", () => {
    renderNotices();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("renders recoverable warnings with dismiss buttons and hides dismissed ones", async () => {
    const user = userEvent.setup();
    const props = renderNotices({
      warnings: [
        {
          code: "storage-unavailable",
          message:
            "Browser storage is unavailable. Changes are kept for this session only.",
        },
        {
          code: "library-soft-limit",
          message: "You have reached the card limit.",
        },
        {
          code: "storage-quota-exceeded",
          message: "Dismissed quota warning.",
        },
      ],
      dismissedWarningCodes: ["storage-quota-exceeded"],
    });

    expect(
      screen.getByText(
        "Browser storage is unavailable. Changes are kept for this session only.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText("You have reached the card limit."),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("Dismissed quota warning."),
    ).not.toBeInTheDocument();

    const dismissButtons = screen.getAllByRole("button", {
      name: "Dismiss notice",
    });
    expect(dismissButtons).toHaveLength(2);
    await user.click(dismissButtons[0]!);
    expect(props.onDismiss).toHaveBeenCalledWith("storage-unavailable");
  });

  it("shows non-dismissible read-only banners with reason-specific copy", () => {
    for (const [reason, copy] of Object.entries(READ_ONLY_COPY)) {
      const { unmount } = render(
        <StorageNotices
          {...baseProps}
          readOnly
          readOnlyReason={reason as keyof typeof READ_ONLY_COPY}
          warnings={[
            {
              code: "future-version-readonly",
              message: "Future version warning.",
            },
          ]}
        />,
      );
      expect(screen.getByText(copy)).toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: "Dismiss notice" }),
      ).not.toBeInTheDocument();
      unmount();
    }
  });

  it("shows and dismisses the card-not-found notice", async () => {
    const user = userEvent.setup();
    const props = renderNotices({ storeNotice: "card-not-found" });

    expect(screen.getByText(CARD_NOT_FOUND_MESSAGE)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Dismiss notice" }));
    expect(props.onDismiss).toHaveBeenCalledWith("card-not-found");
  });

  it("shows the cross-tab banner and invokes reload and keep editing actions", async () => {
    const user = userEvent.setup();
    const props = renderNotices({ externalChangePending: true });

    expect(
      screen.getByText("This card changed in another tab"),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Reload latest" }));
    expect(props.onReloadLatest).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole("button", { name: "Keep editing" }));
    expect(props.onKeepEditing).toHaveBeenCalledTimes(1);
  });
});
