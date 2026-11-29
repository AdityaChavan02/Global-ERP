/**
 * "Has any attendance changed?" without asking the database. Open screens poll this every few seconds and reload their
 * data only when the stamp differs. Kept in memory: the server runs as one instance, and after a restart the new stamp
 * simply makes each screen reload once.
 */
let stamp = Date.now();

export const attendanceChanged = (): void => { stamp = Math.max(Date.now(), stamp + 1); };
export const attendanceStamp = (): number => stamp;
