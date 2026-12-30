import {serviceDay} from '../service-day';

// PKS route legends combine alternative operating days with unconditional exclusions.
// Route variants (e.g. _JN) do not restrict service.
// Accept both separate API symbols and printed combinations like Dl or S(J)(k).
// Never interpret letters inside a destination suffix or an unknown word.
export function pksSymbols(legends: string[] | string): string[] {
  const values: any[] = Array.isArray(legends) ? legends : [legends];
  return values.flatMap(value => {
    const raw = typeof value === 'string' ? value : value?.code ?? value?.symbol ?? '';
    return String(raw).normalize('NFC').replaceAll('6Ĺ›','6ś').split(/[\s,;|]+/).flatMap(part => {
      const tokens = part.match(/\(D\)|\([^()]*\)|\[[^\]]*\]|_.*|6ś|1-4|2-5|5\/6|6\/7|[1234567+DSCEagblmThe]/gu);
      return tokens && tokens.join('') === part ? [...tokens] : part ? [part] : [];
    });
  });
}
export function isJourneyRunning(legends: string[] | string, date: string) {
  if (!legends?.length) return true;
  const {weekday, holiday, working, summerBreak, schoolBreak, newYearsEve, easterOffset} = serviceDay(date);
  const sunday = weekday === 0 || Boolean(holiday);
  const firstDay = easterOffset === 0 || date.endsWith('-12-25');
  let restricted = false, runs = false;
  for (const code of pksSymbols(legends)) {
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
      case '1': case '2': case '3': case '4': case '5': match = weekday === Number(code) && !holiday; break;
      case '1-4': match = working && weekday <= 4; break;
      case '2-5': match = working && weekday >= 2; break;
      case '5/6': match = weekday === 5; break;
      case '6/7': match = weekday === 6; break;
      default: continue;
    }
    restricted = true;
    runs ||= match;
  }
  return !restricted || runs;
}
