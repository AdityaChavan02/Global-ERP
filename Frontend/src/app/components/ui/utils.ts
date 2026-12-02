import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

// Our own text sizes. Unless they are declared as sizes, merging takes them for colours and drops the real colour
// (white button text vanished that way).
const twMerge = extendTailwindMerge<"app-text">({
  extend: { classGroups: { "app-text": [{ text: ["display", "page-title", "section", "subtitle", "body", "label", "caption", "overline", "metric"] }] } },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
