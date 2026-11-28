import { ComponentProps, createContext, ReactNode, useContext } from "react";

/**
 * View access: the same page and tables, with nothing that changes anything. AreaGate sets this from the person's grant for
 * the page's module; buttons and row actions read it. A person's own pages belong to no module, so they are never view-only.
 * The server refuses the same changes, so this only keeps the screen honest.
 */
const ViewOnlyContext = createContext(false);

export function ViewOnlyProvider({ value, children }: { value: boolean; children: ReactNode }) {
  return <ViewOnlyContext.Provider value={value}>{children}</ViewOnlyContext.Provider>;
}

export function useViewOnly(): boolean {
  return useContext(ViewOnlyContext);
}

/** Wraps controls that change something and are not a <Button write>. */
export function EditOnly({ children }: { children: ReactNode }) {
  return useViewOnly() ? null : <>{children}</>;
}

/** A plain <button> that changes something: not shown with view access. */
export function WriteButton(props: ComponentProps<"button">) {
  return useViewOnly() ? null : <button type="button" {...props} />;
}
