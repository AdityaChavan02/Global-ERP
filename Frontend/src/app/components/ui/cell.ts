import type { ReactNode } from "react";

/**
 * Draws a table cell by calling its function. flexRender would mount the function as a component, so a screen that
 * builds its columns on each redraw would throw every cell away and make it again: typing lost its place, open boxes
 * closed and each row asked the server again. Cell functions must therefore not use hooks.
 */
export function renderCell<C>(cell: ReactNode | ((ctx: C) => unknown) | undefined, ctx: C): ReactNode {
  return (typeof cell === "function" ? (cell as (c: C) => unknown)(ctx) : cell) as ReactNode;
}
