import type { HolidayType } from "../services/hrmsApi";

/**
 * A searchable convenience list for the F10 holiday editor - names and a
 * suggested GOVT/OPTIONAL type only. Deliberately does NOT carry dates for
 * the lunar-calendar festivals (Diwali, Holi, Eid, Raksha Bandhan, ...):
 * their Gregorian date shifts every year and guessing it here risks
 * putting a wrong statutory holiday on the calendar. HR always picks the
 * actual date. The handful with a genuinely fixed date (Republic Day,
 * Independence Day, Gandhi Jayanti, Christmas, New Year's Day, Maharashtra
 * Day - fixed by law/convention, not the lunar calendar) carry one as a
 * pre-fill; HR can still change it.
 */
export interface HolidaySuggestion {
  name: string;
  type: HolidayType;
  /** MM-DD, current-year-agnostic. Only set for genuinely fixed-date holidays. */
  fixedMonthDay?: string;
}

export const INDIAN_HOLIDAY_SUGGESTIONS: HolidaySuggestion[] = [
  { name: "New Year's Day", type: "OPTIONAL", fixedMonthDay: "01-01" },
  { name: "Republic Day", type: "GOVT", fixedMonthDay: "01-26" },
  { name: "Maharashtra Day", type: "OPTIONAL", fixedMonthDay: "05-01" },
  { name: "Independence Day", type: "GOVT", fixedMonthDay: "08-15" },
  { name: "Gandhi Jayanti", type: "GOVT", fixedMonthDay: "10-02" },
  { name: "Christmas", type: "GOVT", fixedMonthDay: "12-25" },
  { name: "Holi", type: "GOVT" },
  { name: "Gudi Padwa", type: "OPTIONAL" },
  { name: "Good Friday", type: "OPTIONAL" },
  { name: "Eid al-Fitr", type: "GOVT" },
  { name: "Eid al-Adha (Bakrid)", type: "OPTIONAL" },
  { name: "Raksha Bandhan", type: "OPTIONAL" },
  { name: "Janmashtami", type: "OPTIONAL" },
  { name: "Ganesh Chaturthi", type: "GOVT" },
  { name: "Navratri (first day)", type: "OPTIONAL" },
  { name: "Dussehra (Vijayadashami)", type: "GOVT" },
  { name: "Diwali (Laxmi Pujan)", type: "GOVT" },
  { name: "Diwali (Bhau Beej)", type: "OPTIONAL" },
  { name: "Guru Nanak Jayanti", type: "OPTIONAL" },
  { name: "Muharram", type: "OPTIONAL" },
];

function currentYearDate(monthDay: string, year: number): string {
  const [month, day] = monthDay.split("-");
  return `${year}-${month}-${day}`;
}

/** Pre-fill a date for the current year if this suggestion has a fixed one. */
export function suggestedDateForYear(suggestion: HolidaySuggestion, year: number): string | undefined {
  return suggestion.fixedMonthDay ? currentYearDate(suggestion.fixedMonthDay, year) : undefined;
}
