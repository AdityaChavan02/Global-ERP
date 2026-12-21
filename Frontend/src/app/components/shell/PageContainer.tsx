import { ReactNode } from "react";

/**
 * Replaces the old per-section HrmsShell wrapper now that every HRMS page
 * renders inside AppShell's shared main content area. Keeps the exact same
 * title/padding treatment HrmsShell used to provide.
 */
export default function PageContainer({ title, actions, stickyActions = false, children }: { title: string; actions?: ReactNode; stickyActions?: boolean; children: ReactNode }) {
  return (
    <div className="flow-children px-4 sm:px-6 lg:px-8 py-4 md:py-8 max-w-[1600px] mx-auto">
      {/* stickyActions keeps the title row (and its Save button) pinned to the top right while the page scrolls. */}
      <div className={`mb-6 flex flex-wrap items-center justify-between gap-3 ${stickyActions ? "sticky top-0 z-20 -mx-2 rounded-md bg-card/95 px-2 py-2 backdrop-blur" : ""}`}>
        <h1 className="text-page-title text-primary max-md:sr-only">{title}</h1>
        {actions && <div className="ml-auto">{actions}</div>}
      </div>
      {children}
    </div>
  );
}
