// Feste Kennfarbe pro Mannschaft: derselbe Name ergibt überall dieselbe Farbe.
// Bewusst kein Marineblau, damit die Kennfarbe sich von Schrift und Linien abhebt.
const palette = [
  "#1f6b45",
  "#a4471f",
  "#0f6e7a",
  "#8a6400",
  "#9c2f45",
  "#5b6b1e",
  "#2f6fa8",
  "#6e4a2a",
];
export function teamColor(name: string | null) {
  if (!name) return "#6b7a8c";
  let hash = 0;
  for (const char of name) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return palette[hash % palette.length];
}
