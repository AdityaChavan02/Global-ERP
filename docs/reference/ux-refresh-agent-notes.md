# UX & Feature Enhancements Implementation Plan

This document outlines the proposed changes based on the extensive UX and feature requests provided.

## User Review Required

> [!IMPORTANT]
> This is a massive feature epic that touches many parts of the frontend and backend. Please review the proposed changes below and provide approval or feedback before I begin execution.

## Open Questions

> [!WARNING]
> 1. **Grammar Correction:** Running a full natural language processing (NLP) model locally on the backend for grammar correction can be resource-intensive. Are you okay with a robust regex-based formatter (handling capitalization and basic punctuation), or should we integrate a free/open-source external service like LanguageTool?
> 2. **Calendar Component:** We will build the bespoke Advanced Date/Time Picker using our existing UI primitives (Radix) and `date-fns` to match your exact image reference. Does this sound good?

---

## Proposed Changes

### 1. UI & Typography Polish
- **Task Titles:** Update `TaskDrawer.tsx` to render the task name as an `h2` (`text-page-title`) for maximum visibility.
- **Icons & Flags:** Modify `taskMeta.ts` to render Priority flags with `fill-current` matching their color (e.g., solid red for Urgent) and bold text. Ensure planning clock icons are black and bold.
- **Focus Rings:** Globally remove the purple/blue focus rings across the product by updating `theme.css` and input components, replacing them with subtle border color changes.
- **Assignee Pills:** Darken the grey background of assignee pills and make initials bolder.
- **Dropdown Behaviors:** Audit and fix dropdowns (like the assignee selector) to ensure they reliably close when clicking outside of them.
- **Custom Thin Scrollbars:** Implement a slick, thin scrollbar globally for tables and overflowing containers via `aesthetic.css`.

### 2. Chat & Activity UI Enhancements
- **Message Alignment:** Update `ActivityTimeline.tsx` and chat components so the user's own messages align to the right (as distinct bubbles) and others/AI align to the left.
- **Chat Composer Design:** Overhaul the message input field into a full-width, rounded horizontal pill (`rounded-full`), with a transparent `+` icon on the left, a transparent `Send` icon on the right, and reduced height without inner scrollbars.

### 3. Assignee Right Sidebar Profile
- **New Component:** Create `EmployeeProfileDrawer.tsx`.
- **Functionality:** Clicking an assignee's pill opens a right-side panel displaying their details, current projects, efficiency charts, task lists, blockages, and critical pending counts.

### 4. Resizable Activity Column
- **Functionality:** Add a drag-to-resize handle to the Activity column in `TaskDrawer.tsx`.
- **Persistence:** Save the user's preferred column width to their profile/`localStorage`.

### 5. Tag Management & Drag-and-Drop
- **Tag Creation:** Enhance the tag input to allow creating new custom tags ("My Tags") on the fly with aesthetic, fun background colors.
- **Drag & Drop:** Implement vertical drag-and-drop reordering for tags using the 6-dots grab handle (via `@dnd-kit/sortable`).

### 6. Advanced Date/Time Picker
- **New Component:** Build a highly custom calendar dropdown replicating your reference image.
- **Features:** Left-side quick selection panel (Today, Tomorrow, Next Week, etc.), set recurring options, and a scrollable 30-minute interval time picker integrated directly into the dropdown.

### 7. File Uploads with Metadata
- **Enhancement:** Update the task file attachment flow.
- **Metadata:** Require users to provide a Title, Description, and select a Document Type (from an existing dataset/list) when uploading a file.
- **Schema:** Update the backend database schema to store these document metadata fields.

### 8. Smart Task Creation & Grammar Auto-Correction
- **Auto-Categorization:** Implement backend logic to automatically deduce and assign a "Task Type" (e.g., Coding, Drafting, Documentation) based on keywords in the typed task title/description.
- **Grammar Correction:** Integrate an open-source library (or robust formatting logic) to automatically enforce Indian/British English grammar rules (capitalizing first letters, proper spacing) upon task creation.
- **Schema:** Add `taskType` and related metadata fields to the Task database schema.

## Verification Plan

### Automated Tests
- Run `npx tsc -b` and `npx eslint src` to ensure frontend gates remain green.
- Run `vitest` backend tests to verify schema changes for attachments and task types do not break existing flows.

### Manual Verification
- Deploy to Cloudflare Pages preview branch `feat/ux-refresh`.
- Manually test:
  1. Creating a task to observe auto-grammar and auto-categorization.
  2. Dragging and dropping custom colorful tags.
  3. Resizing the activity column and reopening the drawer.
  4. Clicking an assignee to view their new right-sidebar profile.
  5. Selecting dates and times using the new advanced calendar picker.
