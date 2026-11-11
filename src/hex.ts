const HEX_DIGITS = /^(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

export function normalizeHex(value: string): string | null {
  const trimmed = value.trim();
  const digits = trimmed.startsWith("#") ? trimmed.slice(1) : trimmed;
  if (!HEX_DIGITS.test(digits)) {
    return null;
  }

  const lower = digits.toLowerCase();
  if (lower.length === 3) {
    const [red = "", green = "", blue = ""] = lower;
    return `#${red}${red}${green}${green}${blue}${blue}`;
  }

  return `#${lower}`;
}
