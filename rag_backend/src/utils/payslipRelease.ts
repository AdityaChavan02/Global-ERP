/**
 * A month's payslip is released to the employee only once the month is over and the 3rd of the next month has passed
 * (from the 4th, India time). Payroll staff see payslips as soon as they are made.
 */
export function payslipReleaseDate(month: number, year: number): { y: number; m: number; d: number } {
    return month >= 12 ? { y: year + 1, m: 1, d: 4 } : { y: year, m: month + 1, d: 4 };
}

export function payslipReleased(month: number, year: number, now: Date = new Date()): boolean {
    const ist = new Date(now.toLocaleString("en-US", { timeZone: "Asia/Kolkata" }));
    const r = payslipReleaseDate(month, year);
    const today = ist.getFullYear() * 10000 + (ist.getMonth() + 1) * 100 + ist.getDate();
    return today >= r.y * 10000 + r.m * 100 + r.d;
}

export const PAYSLIP_HELD_MESSAGE = "This month's payslip is available from the 4th of next month.";
