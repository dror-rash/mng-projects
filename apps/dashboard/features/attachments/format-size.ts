import { formatNumber, type Locale } from "@repo/i18n";

/**
 * A file size for people: bytes, KB or MB (one decimal), its number in `locale` (task 142). Units stay Latin
 * in both languages and sizes aren't grouped, so English reads as before ("1023 B"). Shown in a
 * `<bdi dir="ltr">` so a Hebrew page reads "1.2 MB", not "MB 1.2".
 */
export function formatSize(bytes: number, locale: Locale) {
  if (bytes < 1024) return `${formatNumber(bytes, locale, { fractionDigits: 0, grouping: false })} B`;
  if (bytes < 1024 * 1024) return `${formatNumber(bytes / 1024, locale, { fractionDigits: 0, grouping: false })} KB`;
  return `${formatNumber(bytes / (1024 * 1024), locale, { fractionDigits: 1, grouping: false })} MB`;
}
