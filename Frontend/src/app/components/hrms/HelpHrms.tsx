import { Video, Image as ImageIcon, FileText, LifeBuoy } from "lucide-react";
import PageContainer from "../shell/PageContainer";

const SECTIONS = [
  { icon: Video, title: "Guide videos", text: "Short videos that walk through each screen. They will appear here as they are recorded." },
  { icon: ImageIcon, title: "Screenshots", text: "Step by step pictures for the everyday jobs: payroll, leave, attendance and hiring." },
  { icon: FileText, title: "Documentation", text: "Written guides and the rules the system follows, such as the attendance and pay rules." },
  { icon: LifeBuoy, title: "Getting help", text: "Stuck on something? Raise an issue from Issue Management and the team will pick it up." },
];

/** The help library. Content is added over time; the page is the one place people look. */
export default function HelpHrms() {
  return (
    <PageContainer title="Help and guides">
      <div className="grid gap-3 sm:grid-cols-2">
        {SECTIONS.map(({ icon: Icon, title, text }) => (
          <section key={title} className="rounded-field border border-border p-4">
            <div className="flex items-center gap-2 font-semibold"><Icon className="h-4 w-4 text-primary" aria-hidden />{title}</div>
            <p className="mt-1 text-body text-muted-foreground">{text}</p>
          </section>
        ))}
      </div>
    </PageContainer>
  );
}
