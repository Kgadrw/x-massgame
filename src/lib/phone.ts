/**
 * Normalize Rwandan phone numbers to E.164 (+250XXXXXXXXX).
 * Accepts: +2507xxxxxxxx, 2507xxxxxxxx, 07xxxxxxxx, 7xxxxxxxx
 */
export function normalizeRwandaPhone(input: string): string | null {
  const digits = input.replace(/[\s\-().]/g, "");

  let national: string | null = null;

  if (/^\+?250[7][0-9]{8}$/.test(digits)) {
    national = digits.replace(/^\+?250/, "");
  } else if (/^0[7][0-9]{8}$/.test(digits)) {
    national = digits.slice(1);
  } else if (/^[7][0-9]{8}$/.test(digits)) {
    national = digits;
  }

  if (!national || !/^7[2-9]\d{7}$/.test(national)) {
    return null;
  }

  return `+250${national}`;
}

export function formatPhoneDisplay(e164: string): string {
  if (!e164.startsWith("+250") || e164.length !== 13) return e164;
  const rest = e164.slice(4);
  return `+250 ${rest.slice(0, 3)} ${rest.slice(3, 6)} ${rest.slice(6)}`;
}
