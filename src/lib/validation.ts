import { UserInputError } from "@/lib/errors";

export function normalizePostcode(postcode: string): string {
  const compact = postcode.trim().toUpperCase().replace(/\s+/g, "");
  if (!compact) {
    throw new UserInputError("A UK postcode is required.");
  }

  if (!/^[A-Z]{1,2}\d[A-Z\d]?\d[A-Z]{2}$/.test(compact)) {
    throw new UserInputError("Enter a valid UK postcode.");
  }

  if (compact.length > 3) {
    return `${compact.slice(0, -3)} ${compact.slice(-3)}`;
  }

  return compact;
}

export function parseDateRange(fromValue: string | null, toValue: string | null): {
  from: string;
  to: string;
} {
  const datePattern = /^\d{4}-\d{2}-\d{2}$/;
  const from = fromValue ?? "";
  const to = toValue ?? from;

  if (!datePattern.test(from) || !datePattern.test(to)) {
    throw new UserInputError("From and to dates must use YYYY-MM-DD.");
  }

  const fromDate = new Date(`${from}T00:00:00Z`);
  const toDate = new Date(`${to}T00:00:00Z`);

  if (
    Number.isNaN(fromDate.valueOf()) ||
    Number.isNaN(toDate.valueOf()) ||
    fromDate.toISOString().slice(0, 10) !== from ||
    toDate.toISOString().slice(0, 10) !== to
  ) {
    throw new UserInputError("Enter valid calendar dates.");
  }

  if (toDate < fromDate) {
    throw new UserInputError("The end date cannot be before the start date.");
  }

  const rangeDays =
    (toDate.valueOf() - fromDate.valueOf()) / (24 * 60 * 60 * 1000) + 1;
  if (rangeDays > 31) {
    throw new UserInputError("Date ranges cannot exceed 31 days.");
  }

  return { from, to };
}

export function parseRadiusMiles(value: string | null, defaultRadius = 25): number {
  if (value === null || value === "") return defaultRadius;
  const radius = Number(value);

  if (!Number.isFinite(radius) || radius <= 0 || radius > 250) {
    throw new UserInputError("Radius must be between 1 and 250 miles.");
  }

  return radius;
}
