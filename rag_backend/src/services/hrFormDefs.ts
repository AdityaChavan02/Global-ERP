/**
 * The paper forms from ECP's workbook (ECP_HR_ERP_23.12.2026.xlsx), as data. One table (hr_forms), one set of rules
 * (routes/hrForms.routes.ts) and one screen serve all of them.
 *
 * A form moves through its steps in order. Each field belongs to one step and can only be changed at that step, by the
 * person the step names: the module holder ("area"), the reporting manager of the person the form is about ("manager"),
 * that person ("subject"), or whoever is named in a field of the form ("named").
 */
export type FieldType = "text" | "long" | "date" | "number" | "select" | "yesno" | "person" | "rows";
export interface Column { key: string; label: string; type: Exclude<FieldType, "rows" | "long">; options?: string[]; step?: string }
export interface Field { key: string; label: string; type: FieldType; step: string; required?: boolean; options?: string[]; columns?: Column[] }
export interface Step { key: string; label: string; by: "area" | "manager" | "subject" | "named"; field?: string; approval?: boolean }
export interface FormDef {
    kind: string;
    label: string;
    description: string;
    area: "training" | "performance" | "recruitment" | "separation";
    subject: "employee" | "student" | "candidate" | "none";
    /** Who may start one, besides whoever holds the module. */
    startBy?: ("manager" | "subject")[];
    /** The person it is about does not see other people's parts until it is finished. */
    confidential?: boolean;
    /** Only whoever holds the module sees it at all. */
    holderOnly?: boolean;
    titleField?: string;
    steps: Step[];
    fields: Field[];
}

const f = (step: string, key: string, label: string, type: FieldType = "text", extra: Partial<Field> = {}): Field => ({ step, key, label, type, ...extra });
const sel = (step: string, key: string, label: string, options: string[], required = false): Field => f(step, key, label, "select", { options, required });
const yes = (step: string, key: string, label: string): Field => f(step, key, label, "yesno");
const col = (key: string, label: string, type: Column["type"] = "text", extra: Partial<Column> = {}): Column => ({ key, label, type, ...extra });
const TYPES = ["Internal", "External", "OJT", "Online"];
const CLEARANCE = ["Pending", "Completed"];

export const FORM_DEFS: FormDef[] = [
    {
        kind: "training_need", label: "Training needs", area: "training", subject: "employee", startBy: ["manager", "subject"], titleField: "training",
        description: "Training Need Analysis: what is needed, the plan, HOD and HR approval, then the result.",
        steps: [{ key: "need", label: "Need and plan", by: "subject" }, { key: "hod", label: "HOD approval", by: "manager", approval: true },
            { key: "hr", label: "HR approval", by: "area", approval: true }, { key: "result", label: "Result", by: "area" }],
        fields: [
            sel("need", "identifiedBy", "Need identified by", ["Employee", "HOD", "HR", "Management"]),
            sel("need", "trainingArea", "Training area", ["Technical Skills", "Machine Operation", "Quality Control", "Software Skills", "Communication Skills", "Safety & 5S", "Leadership Skills", "Documentation"], true),
            f("need", "training", "Specific training required", "text", { required: true }),
            sel("need", "reason", "Reason for training", ["Skill Improvement", "New Technology", "Performance Gap", "New Responsibility", "Other"], true),
            sel("need", "currentLevel", "Current skill level", ["Basic", "Intermediate", "Advanced"]),
            sel("need", "priority", "Priority", ["High", "Medium", "Low"], true),
            sel("need", "trainingType", "Training type", TYPES),
            f("need", "proposedDate", "Proposed training date", "date"),
            f("need", "duration", "Training duration"),
            f("need", "cost", "Estimated cost (Rs)", "number"),
            f("need", "expected", "Expected outcome", "long"),
            f("hod", "hodRemarks", "HOD remarks", "long"),
            f("hr", "hrRemarks", "HR remarks", "long"),
            sel("result", "trainingStatus", "Training status", ["Pending", "Completed"], true),
            f("result", "feedback", "Assessment / feedback", "long"),
            f("result", "effectiveness", "Effectiveness review", "long"),
            f("result", "nextReview", "Next review date", "date"),
        ],
    },
    {
        kind: "training_attendance", label: "Attendance sheets", area: "training", subject: "none", titleField: "topic",
        description: "One sheet per session: who was present, trainer remarks, HOD / HR approval.",
        steps: [{ key: "sheet", label: "Sheet", by: "area" }, { key: "approve", label: "HOD / HR approval", by: "area", approval: true }],
        fields: [
            f("sheet", "topic", "Training programme / topic", "text", { required: true }),
            f("sheet", "department", "Department"),
            f("sheet", "trainer", "Trainer name", "text", { required: true }),
            f("sheet", "date", "Training date", "date", { required: true }),
            f("sheet", "time", "Training time"),
            f("sheet", "venue", "Venue"),
            sel("sheet", "trainingType", "Training type", TYPES),
            f("sheet", "participants", "Participants", "rows", { required: true, columns: [col("person", "Employee", "person"), col("attendance", "Attendance", "select", { options: ["Present", "Absent"] })] }),
            f("sheet", "trainerRemarks", "Trainer remarks", "long"),
            f("sheet", "participantFeedback", "Participant feedback", "long"),
            f("sheet", "coordinator", "HR coordinator", "text"),
            f("approve", "approvalRemarks", "Approval remarks", "long"),
        ],
    },
    {
        kind: "student_fee", label: "Student fees", area: "training", subject: "student", titleField: "course",
        description: "The fee for a student and each payment received.",
        steps: [{ key: "fee", label: "Fee and payments", by: "area" }],
        fields: [
            f("fee", "course", "Course / batch", "text", { required: true }),
            f("fee", "totalFee", "Total fee (Rs)", "number", { required: true }),
            f("fee", "payments", "Payments received", "rows", { columns: [col("date", "Date", "date"), col("amount", "Amount (Rs)", "number"), col("mode", "Mode", "select", { options: ["Cash", "UPI", "Bank transfer", "Cheque"] }), col("receipt", "Receipt no.")] }),
            f("fee", "remarks", "Remarks", "long"),
        ],
    },
    {
        kind: "kra_library", label: "KRA / KPI master", area: "performance", subject: "none", titleField: "designation",
        description: "Role-wise KRA, KPI, weightage and target. Weightage must add up to 100.",
        steps: [{ key: "draft", label: "Draft", by: "area" }, { key: "approve", label: "Approval", by: "area", approval: true }],
        fields: [
            f("draft", "designation", "Designation", "text", { required: true }),
            f("draft", "effectiveFrom", "Effective from", "date", { required: true }),
            f("draft", "kras", "KRAs", "rows", { required: true, columns: [col("kra", "KRA"), col("kpi", "KPI"), col("weightage", "Weightage %", "number"), col("target", "Target")] }),
            f("approve", "approvalRemarks", "Approval remarks", "long"),
        ],
    },
    {
        kind: "appraisal", label: "KRA appraisals", area: "performance", subject: "employee", startBy: ["manager"], confidential: true, titleField: "period",
        description: "Self review, manager review, then HOD / HR calibration. The KRAs come from the master for the person's designation.",
        steps: [{ key: "setup", label: "Set up", by: "manager" }, { key: "self", label: "Self review", by: "subject" }, { key: "review", label: "Manager review", by: "manager" },
            { key: "final", label: "HOD / HR review", by: "area" }],
        fields: [
            sel("setup", "cycle", "Review cycle", ["Monthly", "Quarterly", "Half-yearly", "Annual"], true),
            f("setup", "period", "Review period", "text", { required: true }),
            f("setup", "kras", "KRAs", "rows", { required: true, columns: [col("kra", "KRA"), col("kpi", "KPI"), col("weightage", "Weightage %", "number"), col("target", "Target"),
                col("achievement", "Achievement / evidence", "text", { step: "self" }), col("selfRating", "Self rating (1-5)", "number", { step: "self" }),
                col("managerRating", "Manager rating (1-5)", "number", { step: "review" }), col("managerComment", "Manager comment", "text", { step: "review" })] }),
            f("self", "selfComments", "Self review comments", "long"),
            f("review", "managerComments", "Manager comments", "long", { required: true }),
            f("review", "development", "Development plan", "rows", { columns: [col("action", "Training / coaching / action"), col("owner", "Owner"), col("due", "Due date", "date")] }),
            f("final", "calibration", "HOD / HR comments", "long"),
            sel("final", "outcome", "Final outcome", ["Meets expectations", "Exceeds expectations", "Improvement Plan", "Other"], true),
        ],
    },
    {
        kind: "probation", label: "Probation reviews", area: "performance", subject: "employee", startBy: ["manager"], confidential: true,
        description: "Performance during probation and whether to confirm or extend.",
        steps: [{ key: "review", label: "Manager review", by: "manager" }, { key: "decide", label: "HR decision", by: "area", approval: true }],
        fields: [
            f("review", "dueDate", "Probation ends on", "date", { required: true }),
            sel("review", "performance", "Performance", ["Excellent", "Good", "Average", "Poor"], true),
            sel("review", "conduct", "Attendance and conduct", ["Excellent", "Good", "Average", "Poor"], true),
            f("review", "strengths", "Strengths", "long"),
            f("review", "improve", "Areas to improve", "long"),
            sel("review", "recommendation", "Recommendation", ["Confirm", "Extend", "Improvement Plan", "Do not confirm"], true),
            sel("decide", "outcome", "Final outcome", ["Confirmed", "Extended", "Improvement Plan", "Other"], true),
            f("decide", "extendedTill", "If extended, till", "date"),
            f("decide", "reason", "Reason", "long", { required: true }),
        ],
    },
    {
        kind: "candidate_review", label: "Candidate reviews", area: "recruitment", subject: "candidate", titleField: "position",
        description: "The interview candidate form's HR, department head and director remarks, and the offer result.",
        steps: [{ key: "hr", label: "HR", by: "area" }, { key: "head", label: "Department head and director", by: "area" }, { key: "offer", label: "Offer and joining", by: "area" }],
        fields: [
            f("hr", "position", "Position applied for", "text", { required: true }),
            f("hr", "interviewDate", "Interview date", "date"),
            f("hr", "guardian", "Father's / guardian's name"),
            sel("hr", "gender", "Gender", ["Female", "Male", "Other"]),
            sel("hr", "source", "Recruitment source", ["ApnaHire", "Employee Referral", "Walk-in", "Website", "Social Media", "Other"]),
            yes("hr", "declared", "Declaration signed by candidate"),
            f("hr", "hrRemarks", "HR remarks", "long"),
            f("head", "headRemarks", "Department head remarks", "long"),
            f("head", "directorRemarks", "Director's remarks", "long"),
            sel("head", "interviewStatus", "Interview status", ["Selected", "On Hold", "Not Selected", "Withdrawn"], true),
            sel("offer", "offerStatus", "Offer status", ["Pending", "Issued", "Accepted", "Declined"]),
            f("offer", "joiningDate", "Confirmed joining date", "date"),
            sel("offer", "joining", "Joining", ["Joined", "Not Joined", "Deferred"]),
            f("offer", "employeeId", "Employee ID after joining"),
            f("offer", "closing", "HR remarks on closing", "long"),
        ],
    },
    {
        kind: "handover", label: "Handover forms", area: "separation", subject: "employee", startBy: ["manager", "subject"],
        description: "Work, documents and access handed over, signed off by the person receiving, the department head and HR.",
        steps: [{ key: "handover", label: "Outgoing employee", by: "subject" }, { key: "receive", label: "Receiving employee", by: "named", field: "handoverTo", approval: true },
            { key: "head", label: "Department head", by: "manager", approval: true }, { key: "hr", label: "HR clearance", by: "area", approval: true }],
        fields: [
            f("handover", "handoverTo", "Handover to", "person", { required: true }),
            f("handover", "pendingTasks", "Pending tasks / activities", "long", { required: true }),
            f("handover", "projects", "Ongoing projects / assignments", "long"),
            f("handover", "followUps", "Customer / supplier follow-ups", "long"),
            f("handover", "process", "Work process / instructions", "long"),
            f("handover", "issues", "Pending issues / approvals", "long"),
            f("handover", "contacts", "Important contacts", "long"),
            f("handover", "files", "Physical files and department registers", "long"),
            f("handover", "data", "Customer / supplier data", "long"),
            f("handover", "assets", "Laptop, mobile, keys, ID card, tools", "long"),
            f("handover", "access", "Software, ERP and email access to transfer", "long"),
            f("receive", "receiverRemarks", "Receiving employee remarks", "long"),
            f("head", "headRemarks", "Department head remarks", "long"),
            sel("hr", "workHandover", "Work responsibilities handover", CLEARANCE, true),
            sel("hr", "documents", "Documents and records handover", CLEARANCE, true),
            sel("hr", "assetsReturned", "Company assets returned", CLEARANCE, true),
            sel("hr", "itAccess", "IT / system access deactivated", CLEARANCE, true),
            sel("hr", "deptClearance", "Department clearance", CLEARANCE, true),
            sel("hr", "hrClearance", "HR clearance", CLEARANCE, true),
            f("hr", "hrRemarks", "HR remarks", "long"),
        ],
    },
    {
        kind: "exit_review", label: "Exit interview notes", area: "separation", subject: "employee", holderOnly: true,
        description: "The yes / no questions and eligibility for rehire, recorded by HR.",
        steps: [{ key: "interview", label: "Interview", by: "area" }],
        fields: [
            f("interview", "interviewDate", "Interview date", "date", { required: true }),
            sel("interview", "reason", "Primary reason for leaving", ["Better Job Opportunity", "Salary / Benefits", "Career Growth", "Personal / Family Reasons", "Work Environment", "Management / Supervisor", "Relocation", "Higher Education", "Other"], true),
            sel("interview", "experience", "Overall work experience", ["Excellent", "Good", "Average", "Poor"]),
            yes("interview", "responsibilities", "Satisfied with job responsibilities?"),
            yes("interview", "salary", "Satisfied with salary and benefits?"),
            yes("interview", "environment", "Was the working environment supportive?"),
            yes("interview", "training", "Received adequate training and guidance?"),
            f("interview", "suggestions", "Suggestions for improvement", "long"),
            f("interview", "dues", "Pending dues / issues", "long"),
            yes("interview", "rehire", "Eligible for rehire"),
            f("interview", "hrRemarks", "HR remarks", "long"),
        ],
    },
];

export const formDef = (kind: string) => FORM_DEFS.find((d) => d.kind === kind);
