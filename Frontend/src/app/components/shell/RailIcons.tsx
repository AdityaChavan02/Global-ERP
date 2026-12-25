/**
 * Hand-drawn filled ("solid") icons for the rail and navbar. Kept inline -
 * no icon-library dependency, renders instantly, and every glyph is a
 * single filled path so it reads as a white shape on the coloured tile
 * (ClickUp style). `fill="currentColor"`, so `text-white` on the parent
 * paints the glyph.
 */
import type { SVGProps, ReactNode, ReactElement } from "react";

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

function Svg({ size = 16, children, ...rest }: IconProps & { children: ReactNode }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" {...rest}>
      {children}
    </svg>
  );
}

export type RailIcon = (props: IconProps) => ReactElement;

export const ChatIcon: RailIcon = (p) => (
  <Svg {...p}>
    <path d="M4 5.4C4 4.6 4.6 4 5.4 4h13.2c.8 0 1.4.6 1.4 1.4v9.2c0 .8-.6 1.4-1.4 1.4H10l-4.4 3.7c-.6.5-1.6.1-1.6-.7Z" />
  </Svg>
);

export const HomeIcon: RailIcon = (p) => (
  <Svg {...p}>
    <path d="M11.29 2.6a1.1 1.1 0 0 1 1.42 0l8 6.86c.25.21.39.52.39.84V20a1.4 1.4 0 0 1-1.4 1.4h-3.9a1 1 0 0 1-1-1v-4.2a1 1 0 0 0-1-1h-2.6a1 1 0 0 0-1 1v4.2a1 1 0 0 1-1 1H5.3A1.4 1.4 0 0 1 3.9 20v-9.7c0-.32.14-.63.39-.84Z" />
  </Svg>
);

export const WorkIcon: RailIcon = (p) => (
  <Svg {...p}>
    <path d="M4 20.5V7.4c0-.77.63-1.4 1.4-1.4H10a1.4 1.4 0 0 1 1.4 1.4v2.1H18a1.4 1.4 0 0 1 1.4 1.4v9.6a.5.5 0 0 1-.5.5H4.5a.5.5 0 0 1-.5-.5ZM6.6 9.2h2.2V7H6.6Zm0 3.8h2.2v-2.2H6.6Zm0 3.8h2.2v-2.2H6.6Zm6.6 0h2.2v-2.2h-2.2Zm0-3.8h2.2v-2.2h-2.2Z" />
  </Svg>
);

export const DesignIcon: RailIcon = (p) => (
  <Svg {...p}>
    <path d="M3.7 18.1 18.1 3.7a1 1 0 0 1 1.42 0l.78.78a1 1 0 0 1 0 1.42L5.9 20.3a1 1 0 0 1-.7.3H4a.9.9 0 0 1-.9-.9v-1.2a1 1 0 0 1 .3-.7Zm4.2-1 3-3-2-2-3 3Zm7.5-7.5 3-3-2-2-3 3Z" />
  </Svg>
);

export const FinanceIcon: RailIcon = (p) => (
  <Svg {...p}>
    <path d="M11.5 2.6a1 1 0 0 1 1 0l8.1 4.3a.8.8 0 0 1-.38 1.5H3.78A.8.8 0 0 1 3.4 6.9ZM5 10.2h2.3v7H5Zm5.85 0h2.3v7h-2.3Zm5.85 0H19v7h-2.3ZM3.8 19.2h16.4a.9.9 0 0 1 .9.9v.6a.7.7 0 0 1-.7.7H3.6a.7.7 0 0 1-.7-.7v-.6a.9.9 0 0 1 .9-.9Z" />
  </Svg>
);

export const HrIcon: RailIcon = (p) => (
  <Svg {...p}>
    <path d="M9 11.4a3.4 3.4 0 1 0 0-6.8 3.4 3.4 0 0 0 0 6.8Zm7.2.3a2.85 2.85 0 1 0 0-5.7 2.85 2.85 0 0 0 0 5.7ZM2.6 18.2c0-2.7 2.87-4.4 6.4-4.4s6.4 1.7 6.4 4.4v.7a.9.9 0 0 1-.9.9H3.5a.9.9 0 0 1-.9-.9Zm14.15-3.3c2.6.13 4.65 1.62 4.65 3.8v.5a.7.7 0 0 1-.7.7h-3.02c.1-.28.12-.5.12-.9 0-1.6-.53-2.96-1.42-4.03Z" />
  </Svg>
);

export const PersonalIcon: RailIcon = (p) => (
  <Svg {...p}>
    <path d="M12 2.5a9.5 9.5 0 1 0 0 19 9.5 9.5 0 0 0 0-19Zm0 4a3.2 3.2 0 1 1 0 6.4 3.2 3.2 0 0 1 0-6.4Zm0 13.2a7.7 7.7 0 0 1-5.1-1.94c.05-1.7 3.4-2.63 5.1-2.63s5.05.93 5.1 2.63A7.7 7.7 0 0 1 12 19.7Z" />
  </Svg>
);

export const AssetsIcon: RailIcon = (p) => (
  <Svg {...p}>
    <path d="M4.4 4h15.2c.77 0 1.4.63 1.4 1.4v9.2c0 .77-.63 1.4-1.4 1.4H4.4A1.4 1.4 0 0 1 3 14.6V5.4C3 4.63 3.63 4 4.4 4ZM10 17h4l.5 1.8H16a.9.9 0 0 1 0 1.8H8a.9.9 0 0 1 0-1.8h1.5Z" />
  </Svg>
);

export const TrainingIcon: RailIcon = (p) => (
  <Svg {...p}>
    <path d="M12 3.5 1.5 8.5 12 13.5l8.5-4.05V15a1 1 0 0 0 2 0V8.5L12 3.5ZM6 13v3.2c0 1.8 2.7 3.3 6 3.3s6-1.5 6-3.3V13l-6 2.9L6 13Z" />
  </Svg>
);

export const BookIcon: RailIcon = (p) => (
  <Svg {...p}>
    <path d="M5.5 3h11A2.5 2.5 0 0 1 19 5.5V19a1 1 0 0 1-1 1H6.6A2.1 2.1 0 0 0 5 21.1V3Zm1.9 2.2v2h8.4v-2Z M3.6 18.9V5.5A2.5 2.5 0 0 1 5 3.3v17.8a2.1 2.1 0 0 1-1.4-2.2Z" />
  </Svg>
);

export const SettingsIcon: RailIcon = (p) => (
  <Svg {...p}>
    <path d="M10.6 2.5h2.8l.5 2.4c.5.2 1 .5 1.5.8l2.3-.8 1.4 2.4-1.8 1.6c.1.5.1 1.1 0 1.6l1.8 1.6-1.4 2.4-2.3-.8c-.5.3-1 .6-1.5.8l-.5 2.4h-2.8l-.5-2.4c-.5-.2-1-.5-1.5-.8l-2.3.8-1.4-2.4 1.8-1.6a5 5 0 0 1 0-1.6L4.9 7.3l1.4-2.4 2.3.8c.5-.3 1-.6 1.5-.8Zm1.4 6a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5Z" />
  </Svg>
);

export const AuditIcon: RailIcon = (p) => (
  <Svg {...p}>
    <path d="M6 2.5h8.5L19 7v13.5a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-17a1 1 0 0 1 1-1Zm1.8 9v1.8h8.4v-1.8Zm0 3.6v1.8h5.6v-1.8Z" />
  </Svg>
);

export const SparkleIcon: RailIcon = (p) => (
  <Svg {...p}>
    <path d="M12 2.5c.35 0 .66.22.78.55l1.53 4.16a2 2 0 0 0 1.18 1.18l4.16 1.53a.83.83 0 0 1 0 1.56l-4.16 1.53a2 2 0 0 0-1.18 1.18l-1.53 4.16a.83.83 0 0 1-1.56 0l-1.53-4.16a2 2 0 0 0-1.18-1.18l-4.16-1.53a.83.83 0 0 1 0-1.56l4.16-1.53a2 2 0 0 0 1.18-1.18l1.53-4.16A.83.83 0 0 1 12 2.5ZM19 3a.5.5 0 0 1 .47.33l.5 1.36c.07.2.23.36.43.43l1.36.5a.5.5 0 0 1 0 .94l-1.36.5c-.2.07-.36.23-.43.43l-.5 1.36a.5.5 0 0 1-.94 0l-.5-1.36a.7.7 0 0 0-.43-.43l-1.36-.5a.5.5 0 0 1 0-.94l1.36-.5a.7.7 0 0 0 .43-.43l.5-1.36A.5.5 0 0 1 19 3Z" />
  </Svg>
);

export const PanelToggleIcon: RailIcon = (p) => (
  <Svg {...p}>
    <path d="M4.4 4h15.2c.77 0 1.4.63 1.4 1.4v13.2c0 .77-.63 1.4-1.4 1.4H4.4A1.4 1.4 0 0 1 3 18.6V5.4C3 4.63 3.63 4 4.4 4Zm4.35 1.6H4.9a.3.3 0 0 0-.3.3v12.2c0 .17.13.3.3.3h3.85Zm1.6 0v12.8h9.15a.3.3 0 0 0 .3-.3V5.9a.3.3 0 0 0-.3-.3Z" />
  </Svg>
);

export const ErpIcon: RailIcon = (p) => (
  <Svg {...p}>
    <path d="M4 4h7v7H4Zm9 0h7v7h-7ZM4 13h7v7H4Zm11.5 0a4.5 4.5 0 1 1 0 9 4.5 4.5 0 0 1 0-9Z" />
  </Svg>
);
