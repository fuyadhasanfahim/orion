// Bangladesh mobile number normalization — the single shared place this
// logic lives, so Guest lookup/creation always agrees on what counts as
// "the same phone number". Deliberately conservative: only recognizes the
// three input shapes hotel staff actually type (local, country-code, and
// +country-code), and rejects anything else rather than guessing.
//
// A valid BD mobile subscriber number is 10 digits after the country code:
// operator prefix 13-19, e.g. 1712345678 (from 01712345678 / 8801712345678
// / +8801712345678).
const BD_LOCAL_SUBSCRIBER_REGEX = /^1[3-9]\d{8}$/;

/**
 * Normalizes a Bangladesh mobile number to a single canonical form
 * (+8801XXXXXXXXX). Returns null if the input isn't a recognizable BD
 * mobile number — callers must treat null as "invalid", not "unknown".
 */
export function normalizeBangladeshPhone(input: string): string | null {
    const digits = input.replace(/\D/g, "");

    let subscriber: string;
    if (digits.length === 11 && digits.startsWith("0")) {
        subscriber = digits.slice(1);
    } else if (digits.length === 13 && digits.startsWith("880")) {
        subscriber = digits.slice(3);
    } else {
        return null;
    }

    if (!BD_LOCAL_SUBSCRIBER_REGEX.test(subscriber)) return null;
    return `+880${subscriber}`;
}
