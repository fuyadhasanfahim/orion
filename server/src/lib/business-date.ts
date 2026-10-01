// The hotel's business date — today's calendar day in Asia/Dhaka, as
// YYYY-MM-DD (en-CA formats that way), matching the calendar-date contract
// reservations and room blocks use. Never derive "today" from UTC: between
// 00:00 and 06:00 Dhaka time UTC is still on the previous day.
export function todayBusinessDate(now: Date = new Date()): string {
    return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka" }).format(now);
}

// A YYYY-MM-DD business date as the UTC-midnight Date that Prisma uses for
// DATE columns (reservation stay dates, room blocks).
export function calendarDate(value: string): Date {
    return new Date(`${value}T00:00:00.000Z`);
}

export function addBusinessDays(value: string, days: number): string {
    const date = calendarDate(value);
    date.setUTCDate(date.getUTCDate() + days);
    return date.toISOString().slice(0, 10);
}

// The instant a business day starts in Dhaka — for filtering TIMESTAMP
// columns (payments, invoices, logs) by business date. Bangladesh has been a
// fixed UTC+6 with no DST since 2009.
export function businessDayStart(value: string): Date {
    return new Date(`${value}T00:00:00.000+06:00`);
}
