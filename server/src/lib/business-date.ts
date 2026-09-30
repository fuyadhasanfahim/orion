// The hotel's business date — today's calendar day in Asia/Dhaka, as
// YYYY-MM-DD (en-CA formats that way), matching the calendar-date contract
// reservations and room blocks use. Never derive "today" from UTC: between
// 00:00 and 06:00 Dhaka time UTC is still on the previous day.
export function todayBusinessDate(now: Date = new Date()): string {
    return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka" }).format(now);
}
