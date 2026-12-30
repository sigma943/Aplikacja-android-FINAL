import {serviceDay} from '../service-day';

// PKS route legends combine alternative operating days with unconditional exclusions.
// Route variants (e.g. _JN) do not restrict service.
// Accept both separate API symbols and printed combinations like Dl or S(J)(k).
// Never interpret letters inside a destination suffix or an unknown word.
export function pksSymbols(legends: unknown): string[] {
  const values: any[] = Array.isArray(legends) ? legends.flat() : [legends];
  return values.flatMap(value => {
    const raw = typeof value === 'string' || typeof value === 'number' ? value : value?.code ?? value?.symbol ?? value?.sign ?? '';
    return String(raw).normalize('NFC').replaceAll('6Ĺ›','6ś').replace(/[–—]/g,'-').split(/[\s,;|]+/).flatMap(part => {
      const tokens = part.match(/\(D\)|\([^()]*\)|\[[^\]]*\]|_.*|kdN|dWZ|mk|p(?:Ba|NS|RC|BG|Sł|Ex|PP|St|KW|SK|BR|G|NK|WP)|MPK|HpR|Grz|Jar|HyN|Za|26[01]|23[789]|2M|[!#]|6ś|1-4|2-5|5\/6|6\/7|[1234567+DSCEagbdlmThe]/gu);
      return tokens && tokens.join('') === part ? [...tokens] : part ? [part] : [];
    });
  });
}
export function isJourneyRunning(legends: unknown, date: string) {
  const symbols = pksSymbols(legends);
  if (!symbols.length) return true;
  const {weekday, holiday, working, summerBreak, schoolBreak, newYearsEve, easterOffset} = serviceDay(date);
  const sunday = weekday === 0 || Boolean(holiday);
  const firstDay = easterOffset === 0 || date.endsWith('-12-25');
  let restricted = false, runs = false;
  let hasWeekdays = false, matchesWeekday = false;
  for (const code of symbols) {
    if (code === 'd' && (firstDay || easterOffset===1 || date.endsWith('-01-01') || date.endsWith('-12-26'))) return false;
    // 1,3,4 are alternatives within S134. They narrow S instead of overriding it.
    if (/^[1-5]$/.test(code) || code === '1-4' || code === '2-5') {
      hasWeekdays = true;
      matchesWeekday ||= working && (code==='1-4' ? weekday<=4 : code==='2-5' ? weekday>=2 : weekday===Number(code));
      continue;
    }
    const eve = date.endsWith('-12-24');
    if ((code === 'm' && (eve || newYearsEve)) || (code === 'g' && eve) ||
        (code === 'h' && (eve || easterOffset === -1)) || (code === 'e' && summerBreak)) return false;
    if ((code === 'l' && newYearsEve) || (code === 'T' && easterOffset === -1) ||
        (code === 'a' && firstDay) || (code === 'b' && (firstDay || date.endsWith('-01-01')))) return false;
    let match: boolean;
    switch (code) {
      case 'D': match = working; break;
      case 'S': match = working && !schoolBreak; break;
      case '(D)': match = working && schoolBreak; break;
      case 'E': match = !sunday; break;
      case 'C': match = !working; break;
      case '6ś': case '6': match = weekday === 6 && !holiday; break;
      case '+': case '7': match = sunday; break;
      case '5/6': match = weekday === 5; break;
      case '6/7': match = weekday === 6; break;
      default: continue;
    }
    restricted = true;
    runs ||= match;
  }
  return (!hasWeekdays || matchesWeekday) && (!restricted || runs);
}
