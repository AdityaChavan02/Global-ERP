import * as React from "react";
import { cn } from "./utils";
import { initials, hashColor } from "../tasks/taskMeta";
import { ResizableDrawer } from "./resizable-drawer";

/** A person's photo, large, in a narrow panel on the right. */
export function PhotoViewer({ open, onClose, name, photo }: { open: boolean; onClose: () => void; name: string; photo: string }) {
  return (
    <ResizableDrawer open={open} onClose={onClose} title={name} defaultWidth={360} minWidth={320}>
      <div className="flex justify-center p-5">
        <img src={photo} alt={name} className="aspect-[3/4] w-full max-w-[280px] rounded-card border border-border object-cover shadow-sm" />
      </div>
    </ResizableDrawer>
  );
}

/**
 * One avatar for the whole product: the person's photo when it is on file,
 * their initials on a tinted circle otherwise. A broken / missing image
 * falls back to the initials too.
 */
export function Avatar({
  name,
  photo,
  size = 32,
  className,
  title,
}: {
  name: string;
  photo?: string | null;
  size?: number;
  className?: string;
  title?: string;
}) {
  const [failed, setFailed] = React.useState(false);
  const [zoom, setZoom] = React.useState(false);
  const dim = { width: size, height: size } as const;
  const showPhoto = !!photo && !failed;

  return (
    <>
    <span
      title={title ?? name}
      onClick={showPhoto ? (e) => { e.stopPropagation(); setZoom(true); } : undefined}
      style={dim}
      className={cn(
        "inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full",
        !showPhoto && hashColor(name),
        showPhoto && "cursor-zoom-in",
        className,
      )}
    >
      {showPhoto ? (
        <img
          src={photo!}
          alt={name}
          style={dim}
          className="h-full w-full object-cover"
          onError={() => setFailed(true)}
        />
      ) : (
        <span className="font-semibold leading-none" style={{ fontSize: Math.round(size * 0.4) }}>
          {initials(name)}
        </span>
      )}
    </span>
    {showPhoto && <PhotoViewer open={zoom} onClose={() => setZoom(false)} name={name} photo={photo!} />}
    </>
  );
}
