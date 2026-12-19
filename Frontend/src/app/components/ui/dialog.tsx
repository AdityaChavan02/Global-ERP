"use client";

import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { XIcon } from "lucide-react";

import { cn } from "./utils";
import { useHorizontalResize } from "./useHorizontalResize";
import { useReserveRightPanel } from "../shell/rightPanel";

function Dialog({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Root>) {
  return <DialogPrimitive.Root data-slot="dialog" {...props} />;
}

function DialogTrigger({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Trigger>) {
  return <DialogPrimitive.Trigger data-slot="dialog-trigger" {...props} />;
}

function DialogPortal({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Portal>) {
  return <DialogPrimitive.Portal data-slot="dialog-portal" {...props} />;
}

function DialogClose({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Close>) {
  return <DialogPrimitive.Close data-slot="dialog-close" {...props} />;
}

function DialogOverlay({
  className,
  centered,
  elevated,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Overlay> & { centered?: boolean; elevated?: boolean }) {
  return (
    <DialogPrimitive.Overlay
      data-slot="dialog-overlay"
      className={cn(
        "data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 fixed inset-0",
        elevated ? "z-[205]" : "z-50",
        // Centered dialogs (EventDialog) keep the classic dim. The default
        // is now a right-side drawer with no dimming - the screen behind
        // stays visible, the panel is set off by its shadow.
        centered ? "bg-black/50" : "bg-transparent",
        className,
      )}
      {...props}
    />
  );
}

/**
 * Reserves the drawer's width in the shell (pushing the main content left)
 * only while it is actually mounted - i.e. while `DialogPrimitive.Content`
 * is rendered (open, or exit-animating). Rendering this inside Content
 * rather than in the DialogContent wrapper is deliberate: the wrapper stays
 * mounted whenever `<Dialog>` is in the tree, open or not, so a reservation
 * placed there would leave a phantom gap on every page that merely declares
 * a drawer dialog.
 */
function DrawerReservation({
  contentRef,
  fixedWidth,
}: {
  contentRef: React.RefObject<HTMLDivElement | null>;
  fixedWidth?: number;
}) {
  const [closing, setClosing] = React.useState(false);
  const [measured, setMeasured] = React.useState(0);

  React.useEffect(() => {
    const el = contentRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setMeasured(el.offsetWidth));
    ro.observe(el);
    const mo = new MutationObserver(() => setClosing(el.getAttribute("data-state") === "closed"));
    mo.observe(el, { attributes: true, attributeFilter: ["data-state"] });
    return () => { ro.disconnect(); mo.disconnect(); };
  }, [contentRef]);

  useReserveRightPanel(!closing, fixedWidth ?? measured);
  return null;
}

/**
 * DialogContent renders as a right-side, non-modal-looking drawer by default:
 * no dim, soft left shadow, its own contained scroll, width sized to the
 * `max-w-*` / `w-*` the caller passes (short forms stay narrow, long forms
 * get wider). Pass `centered` for a classic centre-screen dialog
 * (EventDialog does). Pass `resizable` (drawer only) for a drag-to-widen
 * left edge, remembered per `resizeKey`. Pass `elevated` to stack above a
 * `ResizableDrawer` (z-[200]) - e.g. a centred form opened from inside one.
 */
function DialogContent({
  className,
  children,
  centered = false,
  elevated = false,
  resizable = false,
  resizeKey = "global-erp.dialog.width",
  defaultWidth = 420,
  minWidth = 360,
  fullHeightFromLeft = false,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Content> & {
  centered?: boolean;
  elevated?: boolean;
  resizable?: boolean;
  resizeKey?: string;
  defaultWidth?: number;
  minWidth?: number;
  /** Kept for callers; every drawer now sits below the navbar and opens from the right. */
  fullHeightFromLeft?: boolean;
}) {
  const { width, dragHandleProps } = useHorizontalResize({ storageKey: resizeKey, defaultWidth, minWidth });
  const asDrawer = !centered;
  const doResize = asDrawer && resizable;
  const contentRef = React.useRef<HTMLDivElement>(null);

  return (
    <DialogPortal data-slot="dialog-portal">
      <DialogOverlay centered={centered} elevated={elevated} />
      <DialogPrimitive.Content
        ref={contentRef}
        data-slot="dialog-content"
        data-drawer={asDrawer || undefined}
        style={
          asDrawer
            ? {
                boxShadow: "var(--shadow-drawer-left)",
                // clear the 48px navbar; --shell-gap inset on the other three
                // edges (matches AppShell's card gutter + the Copilot panel)
                top: "calc(48px + var(--shell-gap, 2px))",
                bottom: "var(--shell-gap, 2px)",
                right: "var(--shell-gap, 2px)",
                // a caller's max-h-[90vh] would stop the panel short of the bottom; a side panel always runs the full height
                maxHeight: "none",
                // leave the page at least ~380px beside the drawer so it can always push instead of cover
                maxWidth: "min(96vw, max(360px, calc(100vw - 720px)))",
                ...(doResize ? { width } : null),
              }
            : undefined
        }
        className={cn(
          "@container surface-glass border p-6 duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0",
          elevated ? "z-[210]" : "z-50",
          centered
            ? "fixed top-[50%] left-[50%] grid w-full max-w-[calc(100%-2rem)] translate-x-[-50%] translate-y-[-50%] gap-4 rounded-card shadow-overlay data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 sm:max-w-lg"
            : cn("fixed flex flex-col gap-4 overflow-y-auto overscroll-contain rounded-md", "data-[state=closed]:slide-out-to-right-12 data-[state=open]:slide-in-from-right-12"),
          !centered && !doResize && "w-[36rem]",
          className,
        )}
        {...props}
      >
        {asDrawer && <DrawerReservation contentRef={contentRef} fixedWidth={doResize ? width : undefined} />}
        {doResize && (
          <div
            {...dragHandleProps}
            className="absolute left-0 inset-y-0 z-20 w-2 cursor-col-resize group"
          >
            <div className="mx-auto h-full w-px bg-transparent transition-colors group-hover:bg-primary/40" />
          </div>
        )}
        {children}
        <DialogPrimitive.Close className="ring-offset-background focus:ring-ring data-[state=open]:bg-accent data-[state=open]:text-muted-foreground absolute top-4 right-4 rounded-xs opacity-70 transition-opacity hover:opacity-100 focus:ring-2 focus:ring-offset-2 focus:outline-hidden disabled:pointer-events-none [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4">
          <XIcon />
          <span className="sr-only">Close</span>
        </DialogPrimitive.Close>
      </DialogPrimitive.Content>
    </DialogPortal>
  );
}

function DialogHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="dialog-header"
      className={cn("flex flex-col gap-2 text-center sm:text-left", className)}
      {...props}
    />
  );
}

function DialogFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="dialog-footer"
      className={cn(
        "flex flex-col-reverse gap-2 sm:flex-row sm:justify-end",
        className,
      )}
      {...props}
    />
  );
}

function DialogTitle({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Title>) {
  return (
    <DialogPrimitive.Title
      data-slot="dialog-title"
      className={cn("text-lg leading-none font-semibold", className)}
      {...props}
    />
  );
}

function DialogDescription({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Description>) {
  return (
    <DialogPrimitive.Description
      data-slot="dialog-description"
      className={cn("text-muted-foreground text-sm", className)}
      {...props}
    />
  );
}

export {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
};
