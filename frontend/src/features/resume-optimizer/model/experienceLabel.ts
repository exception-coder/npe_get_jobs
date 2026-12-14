export function experienceLabel(raw?: string): string {
  const text = raw?.trim() ?? '';
  const years = text.match(/^(\d{1,2}(?:\.\d+)?)\s*年\s*[+＋]?\s*(?:[（(][^）)]*[）)])?$/);
  return years ? years[1] + '年' : text;
}
