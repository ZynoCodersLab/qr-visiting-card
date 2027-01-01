import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import Link from "next/link";
import { describe, expect, it, vi } from "vitest";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Separator } from "@/components/ui/separator";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

describe("Button", () => {
  it("renders default type button and supports asChild links", () => {
    render(
      <>
        <Button>Save</Button>
        <Button asChild variant="secondary" size="sm">
          <Link href="/next" prefetch={false}>
            Go next
          </Link>
        </Button>
      </>,
    );

    expect(screen.getByRole("button", { name: "Save" })).toHaveAttribute(
      "type",
      "button",
    );
    const link = screen.getByRole("link", { name: "Go next" });
    expect(link).toHaveAttribute("href", "/next");
    expect(link).not.toHaveAttribute("type");
    expect(link).toHaveClass("border-border-control");
  });
});

describe("Field, Input, and Textarea", () => {
  it("links description and error with ARIA attributes and renders alert", () => {
    render(
      <Field
        label="Full name"
        htmlFor="full-name"
        description="Printed on your card"
        error="Full name is required"
        required
      >
        <Input id="full-name" />
      </Field>,
    );

    const input = screen.getByLabelText(/Full name/);
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toBeRequired();
    const describedBy = input.getAttribute("aria-describedby") ?? "";
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("Full name is required");
    expect(alert).toHaveAttribute("id", expect.stringContaining("error"));
    expect(describedBy).toContain(alert.id);
    expect(describedBy).toContain("description");
    expect(screen.getByText("Printed on your card")).toBeInTheDocument();
  });

  it("applies invalid border on Input and Textarea", () => {
    render(
      <>
        <Input aria-label="Phone" invalid />
        <Textarea aria-label="Note" invalid />
      </>,
    );
    expect(screen.getByLabelText("Phone")).toHaveClass("border-border-invalid");
    const textarea = screen.getByLabelText("Note");
    expect(textarea).toHaveClass("border-border-invalid", "min-h-[96px]");
  });
});

describe("Switch", () => {
  it("toggles checked state with click and keeps 44px hit wrapper", () => {
    const { container } = render(<Switch aria-label="Include bleed" />);
    const control = screen.getByRole("switch", { name: "Include bleed" });
    expect(control).toHaveAttribute("aria-checked", "false");
    fireEvent.click(control);
    expect(control).toHaveAttribute("aria-checked", "true");
    expect(control.parentElement).toHaveClass("min-h-11");
    expect(container.querySelector(".h-6.w-11")).toBeInTheDocument();
  });
});

describe("Tabs", () => {
  it("supports arrow key activation with forceMount contents", async () => {
    render(
      <Tabs defaultValue="edit" activationMode="automatic">
        <TabsList variant="segmented" aria-label="Workspace view">
          <TabsTrigger value="edit">Edit</TabsTrigger>
          <TabsTrigger value="preview">Preview</TabsTrigger>
        </TabsList>
        <TabsContent value="edit" forceMount>
          Editor panel
        </TabsContent>
        <TabsContent value="preview" forceMount>
          Preview panel
        </TabsContent>
      </Tabs>,
    );

    const edit = screen.getByRole("tab", { name: "Edit" });
    const preview = screen.getByRole("tab", { name: "Preview" });
    edit.focus();
    expect(edit).toHaveAttribute("aria-selected", "true");

    fireEvent.keyDown(edit, { key: "ArrowRight" });
    await waitFor(() => {
      expect(preview).toHaveAttribute("aria-selected", "true");
      expect(preview).toHaveFocus();
    });
    expect(screen.getByText("Preview panel")).toBeInTheDocument();
    expect(screen.getByText("Editor panel")).toBeInTheDocument();
  });
});

describe("RadioGroup", () => {
  it("supports default and segmented variants", () => {
    render(
      <>
        <RadioGroup defaultValue="3.0" aria-label="vCard version">
          <RadioGroupItem value="3.0" id="v30" />
          <RadioGroupItem value="4.0" id="v40" />
        </RadioGroup>
        <RadioGroup
          variant="segmented"
          defaultValue="us"
          aria-label="Card size"
        >
          <RadioGroupItem value="us">US</RadioGroupItem>
          <RadioGroupItem value="eu">EU</RadioGroupItem>
        </RadioGroup>
      </>,
    );

    expect(screen.getAllByRole("radio")).toHaveLength(4);
    const v40 = document.getElementById("v40") as HTMLElement;
    fireEvent.click(v40);
    expect(v40).toHaveAttribute("aria-checked", "true");

    const eu = screen.getByRole("radio", { name: "EU" });
    fireEvent.click(eu);
    expect(eu).toHaveAttribute("aria-checked", "true");
    expect(eu).toHaveTextContent("EU");
  });
});

describe("Slider", () => {
  it("steps through 0..24 values with keyboard controls", () => {
    render(
      <Slider
        min={0}
        max={24}
        step={1}
        defaultValue={[16]}
        thumbLabel="Corner radius"
      />,
    );

    const slider = screen.getByRole("slider", { name: "Corner radius" });
    expect(slider).toHaveAttribute("aria-valuemin", "0");
    expect(slider).toHaveAttribute("aria-valuemax", "24");
    expect(slider).toHaveAttribute("aria-valuenow", "16");

    slider.focus();
    fireEvent.keyDown(slider, { key: "ArrowRight" });
    expect(slider).toHaveAttribute("aria-valuenow", "17");
    fireEvent.keyDown(slider, { key: "Home" });
    expect(slider).toHaveAttribute("aria-valuenow", "0");
    fireEvent.keyDown(slider, { key: "End" });
    expect(slider).toHaveAttribute("aria-valuenow", "24");
  });
});

describe("Dialog", () => {
  it("opens with accessible title and closes with Escape and close button", async () => {
    render(
      <Dialog>
        <DialogTrigger asChild>
          <Button>Open dialog</Button>
        </DialogTrigger>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>Export card</DialogTitle>
            <DialogDescription>Choose export options.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="secondary">Done</Button>
            </DialogClose>
          </DialogFooter>
        </DialogContent>
      </Dialog>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Open dialog" }));
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Export card" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Choose export options.")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: "Open dialog" }));
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
  });
});

describe("AlertDialog", () => {
  it("traps focus, cancels with Escape, and fires explicit action", async () => {
    const onConfirm = vi.fn();
    render(
      <AlertDialog>
        <AlertDialogTrigger asChild>
          <Button variant="danger">Reset library</Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Reset cards?</AlertDialogTitle>
            <AlertDialogDescription>
              This removes every saved card on this device.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep cards</AlertDialogCancel>
            <AlertDialogAction onClick={onConfirm}>
              Reset everything
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Reset library" }));
    const dialog = await screen.findByRole("alertdialog");
    expect(dialog).toBeInTheDocument();
    expect(dialog.contains(document.activeElement)).toBe(true);

    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => {
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: "Reset library" }));
    await screen.findByRole("alertdialog");
    fireEvent.click(screen.getByRole("button", { name: "Reset everything" }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });
});

describe("DropdownMenu", () => {
  it("opens with keyboard, shows radio state, and restores focus on Escape", async () => {
    render(
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="secondary">Options</Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuLabel>View</DropdownMenuLabel>
          <DropdownMenuItem>Open</DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuRadioGroup value="compact">
            <DropdownMenuRadioItem value="compact">
              Compact
            </DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="roomy">Roomy</DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>,
    );

    const trigger = screen.getByRole("button", { name: "Options" });
    trigger.focus();
    fireEvent.keyDown(trigger, { key: "Enter" });

    expect(
      await screen.findByRole("menuitemradio", { name: "Compact" }),
    ).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("menuitem", { name: "Open" })).toBeInTheDocument();

    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => {
      expect(
        screen.queryByRole("menuitemradio", { name: "Compact" }),
      ).not.toBeInTheDocument();
    });
    expect(trigger).toHaveFocus();
  });
});

describe("Tooltip", () => {
  it("shows tooltip content on trigger focus", async () => {
    render(
      <TooltipProvider delayDuration={0}>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="ghost">Help</Button>
          </TooltipTrigger>
          <TooltipContent>Runs locally</TooltipContent>
        </Tooltip>
      </TooltipProvider>,
    );

    const trigger = screen.getByRole("button", { name: "Help" });
    fireEvent.focus(trigger);
    expect(await screen.findByRole("tooltip")).toHaveTextContent(
      "Runs locally",
    );
  });
});

describe("Alert", () => {
  it("uses alert role for danger and status role for other variants", () => {
    render(
      <>
        <Alert data-testid="danger" variant="danger">
          <AlertTitle>Invalid card</AlertTitle>
          <AlertDescription>Check the highlighted fields.</AlertDescription>
        </Alert>
        <Alert data-testid="info" variant="info">
          <AlertTitle>Saved locally</AlertTitle>
        </Alert>
        <Alert data-testid="warning" variant="warning">
          <AlertTitle>Low contrast</AlertTitle>
        </Alert>
        <Alert data-testid="success" variant="success">
          <AlertTitle>Exported</AlertTitle>
        </Alert>
      </>,
    );

    expect(screen.getByTestId("danger")).toHaveAttribute("role", "alert");
    expect(screen.getByTestId("info")).toHaveAttribute("role", "status");
    expect(screen.getByTestId("warning")).toHaveAttribute("role", "status");
    expect(screen.getByTestId("success")).toHaveAttribute("role", "status");
  });
});

describe("Badge, Card, Separator", () => {
  it("renders badge variants with pill radius and 12px text", () => {
    render(
      <>
        <Badge variant="neutral">Draft</Badge>
        <Badge variant="accent">Active</Badge>
      </>,
    );
    const draft = screen.getByText("Draft");
    expect(draft).toHaveClass("rounded-pill", "text-badge");
    expect(draft).toHaveClass("bg-surface-elevated");
    expect(screen.getByText("Active")).toHaveClass("bg-accent-subtle");
  });

  it("renders card sections and supports compact padding", () => {
    render(
      <Card padding="compact">
        <CardHeader>
          <CardTitle>Card editor</CardTitle>
          <CardDescription>Details</CardDescription>
        </CardHeader>
        <CardContent>Body</CardContent>
        <CardFooter>Footer</CardFooter>
      </Card>,
    );
    expect(
      screen.getByRole("heading", { level: 2, name: "Card editor" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Body").parentElement).toHaveClass("p-4");
  });

  it("renders decorative and semantic separators", () => {
    const { rerender } = render(<Separator />);
    expect(screen.queryByRole("separator")).not.toBeInTheDocument();
    rerender(<Separator decorative={false} orientation="vertical" />);
    expect(screen.getByRole("separator")).toHaveClass("w-px", "h-full");
  });
});
