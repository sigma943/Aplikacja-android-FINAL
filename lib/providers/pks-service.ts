import {serviceDay} from '../service-day';

// PKS route legends combine alternative operating days with unconditional exclusions.
// Route variants (e.g. _JN) do not restrict service.
export function isJourneyRunning(legends: string[], date: string) {
  if (!legends?.length) return true;
  const {weekday, holiday, working, schoolBreak, newYearsEve, easterOffset} = serviceDay(date);
  const sunday = weekday === 0 || Boolean(holiday);
  const firstDay = easterOffset === 0 || date.endsWith('-12-25');
  let restricted = false, runs = false;
  for (const raw of legends) {
    const code = String(raw).trim().replace('6Ĺ›', '6ś');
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
      case '5': match = weekday === 5 && !holiday; break;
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
