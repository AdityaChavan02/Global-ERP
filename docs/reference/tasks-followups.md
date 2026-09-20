# Tasks module - remaining follow-ups

Deferred from PR #17 (list/board/calendar UX + checklist sub-task fields).
Small, self-contained; one PR each.

## T1. Group-by in the list view  - State: PARTIAL (status-only)

The list grouper is hard-wired to status: the group headers render status
pills, "Add task" creates in that status, and collapse state is keyed by
status. Make it configurable, matching the ClickUp control in the
reference image.

### The control (top of the list, above the table)
- [ ] A **Group** button showing the current grouping ("Group: Status")
- [ ] Clicking it opens a small panel:
  - **Group by** select: **Status** (default) / **Assignee** / **Priority**
    / **Tags** / **Due date** / **Task type** / **None**
  - **Direction** select: **Ascending** / **Descending**
  - a **trash** icon that clears grouping (-> flat list)
- [ ] A **Subtasks** toggle (show / hide subtask rows inline)
- [ ] A **Columns** control (show / hide columns: Project, Assignee, Due,
      Priority, Comments, Tags, Time)

### Grouping behaviour
- [ ] `groupBy` state (persist in the URL like `view` / `scope`, or
      `localStorage`)
- [ ] Generic grouper: bucket tasks by the chosen key
  - Status -> the 7 statuses in `STATUS_ORDER`
  - Assignee -> one group per assignee in the directory + "Unassigned"
  - Priority -> `PRIORITY_ORDER`
  - Tags -> one group per distinct tag + "No tag" (a task with N tags
    shows in N groups)
  - Due date -> Overdue / Today / This week / Later / No date
  - Task type -> distinct `task.taskType` values + "Unclassified"
- [ ] Group header shows the group's label as the right chip (status pill,
      assignee avatar+name, priority flag, tag chip, date-bucket label,
      type chip) + the count
- [ ] Direction sorts the **group order** (and within-group keeps the
      existing overdue -> priority -> due sort)
- [ ] Collapse state keyed by the generic group key, not the status
- [ ] "Add task" per group: only sets the field when the group key is a
      writable field (status, priority, assignee, tags, due, type). For
      Due-date / computed buckets, "Add task" creates with no due date
      (or the bucket's representative date for Today / This week).
- [ ] `groupBy: "none"` -> one flat list, no headers, a single "Add task"

### Files
- `Frontend/src/app/components/tasks/TaskListView.tsx` - accept a
  `groupBy` + `direction` + `visibleColumns` prop; replace the
  `STATUS_ORDER` loop with a generic `buildGroups(tasks, groupBy)`
- `Frontend/src/app/components/tasks/TasksPage.tsx` - the Group / Subtasks
  / Columns controls; thread the state down

## T2. Checklist assignee / due / time in the list's expanded rows  - State: PARTIAL (drawer only)

The task drawer already edits checklist item `assigneeId` / `dueDate` /
`timeSeconds` (schema shipped, migration `20260904210000` live). The
list view's expanded checklist rows still render empty `<div/>` cells.

- [ ] In `TaskListView` `Row`, the `ckOpen` checklist sub-rows: fill the
      Project / Assignee / Due / Priority cells with
  - Assignee: a bare inline select (directory), commits via
    `tasksApi.updateChecklist(id, { assigneeId })`
  - Due: a bare inline date input -> `{ dueDate }`
  - Time: a minutes field -> `{ timeSeconds }`
  - (Project cell stays blank - a checklist item inherits the task's
    project)
- [ ] Same borderless "empty shows `-`" treatment as F0.1

## T3. Agent / Copilot - checklist visibility + per-item time  - State: NONE

When the AI copilot renders a task (in `CopilotPanel` / `chat.tsx` tool
output or a task card), the user should be able to expand it and see the
checklist, with each item's tracked time, and the task total.

- [ ] Wherever the copilot surfaces a task, render an expandable checklist
      (reuse the list-view checklist row or a compact read-only version)
- [ ] Show per-item `timeSeconds` and the task total (task time entries +
      sum of checklist `timeSeconds`) - the same `taskTrackedSeconds`
      helper added to `TaskListView`
- [ ] Read-only in the agent view is fine for v1; editing stays in the
      drawer / list
