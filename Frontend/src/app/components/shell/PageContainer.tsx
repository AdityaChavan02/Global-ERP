import { ReactNode } from "react";

/**
 * Replaces the old per-section HrmsShell wrapper now that every HRMS page
 * renders inside AppShell's shared main content area. Keeps the exact same
 * title/padding treatment HrmsShell used to provide.
 */
export default function PageContainer({ title, actions, children }: { title: string; actions?: ReactNode; children: ReactNode }) {
  return (
    <div className="flow-children px-4 sm:px-6 lg:px-8 py-4 md:py-8 max-w-[1600px] mx-auto">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-page-title text-primary max-md:sr-only">{title}</h1>
        {actions}
      </div>
      {children}
    </div>
  );
}
