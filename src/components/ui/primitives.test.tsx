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

  it.each([
    ["accent", ["bg-accent", "text-accent-ink"]],
    ["ghost", ["text-ink-muted", "hover:bg-surface-elevated"]],
    ["danger", ["bg-danger", "hover:bg-danger-hover"]],
  ] as const)("applies the %s variant classes", (variant, expectedClasses) => {
    render(<Button variant={variant}>Action</Button>);
    const button = screen.getByRole("button", { name: "Action" });
    for (const className of expectedClasses) {
      expect(button).toHaveClass(className);
    }
  });

  it.each([
    ["md", ["h-[var(--control-height)]", "px-4", "text-label"]],
    ["lg", ["h-[calc(var(--control-height)+0.25rem)]", "px-5", "text-body"]],
    ["icon", ["size-[var(--control-height)]", "shrink-0"]],
  ] as const)("applies the %s size classes", (size, expectedClasses) => {
    render(<Button size={size}>Action</Button>);
    const button = screen.getByRole("button", { name: "Action" });
    for (const className of expectedClasses) {
      expect(button).toHaveClass(className);
    }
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

  it("wires Textarea inside Field to description, error, and required state", () => {
    render(
      <Field
        label="Notes"
        htmlFor="notes"
        description="Optional details"
        error="Too long"
        required
      >
        <Textarea id="notes" />
      </Field>,
    );

    const textarea = screen.getByLabelText(/Notes/);
    expect(textarea).toBeRequired();
    expect(textarea).toHaveAttribute("aria-invalid", "true");
    const describedBy = textarea.getAttribute("aria-describedby") ?? "";
    expect(describedBy).toContain("description");
    expect(describedBy).toContain(screen.getByRole("alert").id);
  });

  it("wires Switch, Slider, and RadioGroupItem inside Field", () => {
    render(
      <>
        <Field
          label="Include bleed"
          htmlFor="bleed"
          description="Adds bleed space"
          error="Bleed is invalid"
        >
          <Switch id="bleed" aria-label="Include bleed" />
        </Field>
        <Field
          label="Corner radius"
          htmlFor="radius"
          description="Rounds card corners"
          error="Radius is invalid"
        >
          <Slider id="radius" aria-label="Corner radius" defaultValue={[8]} />
        </Field>
        <Field
          label="vCard version"
          htmlFor="v30"
          description="Choose a format"
          error="Version is invalid"
          required
        >
          <RadioGroup aria-label="vCard version">
            <RadioGroupItem id="v30" value="3.0" aria-label="vCard 3.0" />
          </RadioGroup>
        </Field>
      </>,
    );

    const expectWiring = (control: HTMLElement, errorText: string) => {
      expect(control).toHaveAttribute("aria-invalid", "true");
      const describedBy = control.getAttribute("aria-describedby") ?? "";
      expect(describedBy).toContain("description");
      expect(describedBy).toContain(screen.getByText(errorText).id);
    };

    expectWiring(
      screen.getByRole("switch", { name: "Include bleed" }),
      "Bleed is invalid",
    );
    const slider = screen.getByRole("slider", { name: "Corner radius" });
    expectWiring(slider, "Radius is invalid");
    expect(slider).toHaveAttribute("id", "radius");
    expect(screen.getByLabelText("Corner radius")).toBe(slider);
    const radio = screen.getByRole("radio", { name: "vCard 3.0" });
    expectWiring(radio, "Version is invalid");
    expect(radio).toHaveAttribute("aria-required", "true");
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

  it("merges caller className onto the switch root and leaves the wrapper fixed", () => {
    const { container } = render(
      <Switch aria-label="Include bleed" className="ml-2" />,
    );
    const control = screen.getByRole("switch", { name: "Include bleed" });
    expect(control).toHaveClass("ml-2");
    const wrapper = container.firstElementChild;
    expect(wrapper).toHaveClass("inline-flex", "min-h-11", "items-center");
    expect(wrapper).not.toHaveClass("ml-2");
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

  it("renders the underline variant with accent active border", () => {
    render(
      <Tabs defaultValue="edit">
        <TabsList variant="underline" aria-label="Editor sections">
          <TabsTrigger value="edit">Edit</TabsTrigger>
          <TabsTrigger value="preview">Preview</TabsTrigger>
        </TabsList>
        <TabsContent value="edit">Editor panel</TabsContent>
      </Tabs>,
    );

    expect(screen.getByRole("tablist")).toHaveClass(
      "border-b",
      "border-border",
    );
    const edit = screen.getByRole("tab", { name: "Edit" });
    expect(edit).toHaveClass(
      "-mb-px",
      "rounded-none",
      "border-b-2",
      "border-transparent",
    );
    expect(edit.className).toContain("data-[state=active]:border-accent");
    expect(edit.className).toContain("data-[state=active]:text-accent");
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

  it("falls back to aria-label when thumbLabel is omitted", () => {
    render(<Slider aria-label="Card width" defaultValue={[10]} />);
    expect(screen.getByRole("slider", { name: "Card width" })).toHaveAttribute(
      "aria-valuenow",
      "10",
    );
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

  it.each([
    ["md", "max-w-md"],
    ["lg", "max-w-lg"],
  ] as const)("applies the %s dialog width", async (size, expectedClass) => {
    render(
      <Dialog>
        <DialogTrigger asChild>
          <Button>Open {size} dialog</Button>
        </DialogTrigger>
        <DialogContent size={size}>
          <DialogHeader>
            <DialogTitle>Dialog title</DialogTitle>
            <DialogDescription>Dialog description.</DialogDescription>
          </DialogHeader>
        </DialogContent>
      </Dialog>,
    );

    fireEvent.click(
      screen.getByRole("button", { name: `Open ${size} dialog` }),
    );
    expect(await screen.findByRole("dialog")).toHaveClass(expectedClass);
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

  it.each([
    ["warning", ["bg-warning-bg", "text-warning-ink"]],
    ["danger", ["bg-danger-bg", "text-danger-ink"]],
    ["success", ["bg-success-bg", "text-success-ink"]],
  ] as const)("renders the %s badge variant", (variant, expectedClasses) => {
    render(<Badge variant={variant}>Status</Badge>);
    const badge = screen.getByText("Status");
    for (const className of expectedClasses) {
      expect(badge).toHaveClass(className);
    }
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
