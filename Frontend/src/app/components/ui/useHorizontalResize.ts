import * as React from "react";

/**
 * Drag-to-resize width for a right-side panel / drawer. Width is clamped and
 * remembered per `storageKey`. Returns the current width and the props to
 * spread onto a thin grab strip on the panel's LEFT edge.
 *
 *   const { width, dragHandleProps } = useHorizontalResize({ storageKey: "global-erp.copilot.width", defaultWidth: 420 });
 *   <aside style={{ width }}>
 *     <div {...dragHandleProps} className="absolute left-0 inset-y-0 w-1.5 -ml-0.5 cursor-col-resize ..." />
 *   </aside>
 */
export function useHorizontalResize({
    storageKey,
    defaultWidth,
    minWidth = 320,
    maxWidthGap = 200,
}: {
    storageKey: string;
    defaultWidth: number;
    minWidth?: number;
    /** the panel can grow until this many px remain to the left of it */
    maxWidthGap?: number;
}) {
    const maxWidth = React.useCallback(
        () => (typeof window === "undefined" ? defaultWidth : Math.max(minWidth, window.innerWidth - maxWidthGap)),
        [defaultWidth, minWidth, maxWidthGap],
    );

    const [width, setWidth] = React.useState<number>(() => {
        try {
            const v = Number(localStorage.getItem(storageKey));
            if (v && v >= minWidth) return Math.min(v, maxWidth());
        } catch { /* ignore */ }
        return defaultWidth;
    });

    const dragging = React.useRef(false);

    React.useEffect(() => {
        const onMove = (e: MouseEvent) => {
            if (!dragging.current) return;
            setWidth(Math.max(minWidth, Math.min(maxWidth(), window.innerWidth - e.clientX)));
        };
        const onUp = () => {
            if (!dragging.current) return;
            dragging.current = false;
            document.body.style.userSelect = "";
            document.body.style.cursor = "";
            setWidth((w) => {
                try { localStorage.setItem(storageKey, String(w)); } catch { /* ignore */ }
                return w;
            });
        };
        window.addEventListener("mousemove", onMove);
        window.addEventListener("mouseup", onUp);
        return () => {
            window.removeEventListener("mousemove", onMove);
            window.removeEventListener("mouseup", onUp);
        };
    }, [storageKey, minWidth, maxWidth]);

    const onMouseDown = React.useCallback((e: React.MouseEvent) => {
        e.preventDefault();
        dragging.current = true;
        document.body.style.userSelect = "none";
        document.body.style.cursor = "col-resize";
    }, []);

    const dragHandleProps = {
        onMouseDown,
        role: "separator" as const,
        "aria-orientation": "vertical" as const,
        title: "Drag to resize",
    };

    return { width, setWidth, dragHandleProps };
}
