/**
 * What Enter should do in the command palette. A typed command ("dark theme",
 * "methodology") must run that command, not search for a coin of that name; a
 * ticker or coin name must still reach the coin.
 */
export function commandsFirst(query: string, commandLabels: string[], coinNames: string[]): boolean {
  const q = query.trim().toLowerCase();
  if (q.length < 4 || coinNames.some((name) => name.toLowerCase() === q)) return false;
  return commandLabels.some((label) => {
    const l = label.toLowerCase();
    return l.startsWith(q) || l.includes(` ${q}`);
  });
}
