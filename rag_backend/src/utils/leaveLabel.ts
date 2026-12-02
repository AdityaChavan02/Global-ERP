/** What people read. "CL" is the stored name of earned leave (the only paid kind). */
export const leaveLabel = (type: unknown): string => {
    const t = String(type);
    if (t === "CL" || t === "EL") return "earned";
    return t.toLowerCase().replace(/_/g, " ");
};
