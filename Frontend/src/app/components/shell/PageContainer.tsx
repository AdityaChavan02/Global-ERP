import { ReactNode } from "react";

/**
 * Replaces the old per-section HrmsShell wrapper now that every HRMS page
 * renders inside AppShell's shared main content area. Keeps the exact same
 * title/padding treatment HrmsShell used to provide.
 */
export default function PageContainer({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flow-children px-4 sm:px-6 lg:px-8 py-4 md:py-8 max-w-[1600px] mx-auto">
      <h1 className="text-page-title text-primary mb-6 max-md:sr-only">{title}</h1>
      {children}
    </div>
  );
}
