import * as React from "react";
import { cn } from "./utils";
import { initials, hashColor } from "../tasks/taskMeta";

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
  const dim = { width: size, height: size } as const;
  const showPhoto = !!photo && !failed;

  return (
    <span
      title={title ?? name}
      style={dim}
      className={cn(
        "inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full",
        !showPhoto && hashColor(name),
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
  );
}
