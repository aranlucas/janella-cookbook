export { cn } from "cn";

/** Formats a minute count for display, e.g. 25 -> "25 min", 210 -> "3 hr 30 min". */
export function formatMinutes(minutes: number): string {
  if (minutes < 60) {
    return `${minutes} min`;
  }

  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;

  return rest === 0 ? `${hours} hr` : `${hours} hr ${rest} min`;
}

/** The first letter of a title or name, or a whole emoji, for the tile shown when there is no picture. */
export function initial(name: string): string {
  const [first] = new Intl.Segmenter().segment(name.trim());

  return (first?.segment ?? "").toUpperCase();
}

/** "EASY" becomes "Easy". */
export function capitalize(value: string): string {
  return value.charAt(0) + value.slice(1).toLowerCase();
}
