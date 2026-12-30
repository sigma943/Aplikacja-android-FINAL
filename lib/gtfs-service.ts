import type {TimetableFeed} from './journey-timetable';
import {serviceDay} from './service-day';

// Some PKS archives only expand PS/SS/NS by weekday, even on public holidays.
// Never substitute this pattern for a dedicated service or an explicit removal.
const regularPks = new WeakMap<TimetableFeed,boolean>();
function usesThreeGroups(feed: TimetableFeed) {
  if (!regularPks.has(feed)) {
    const groups = new Set(feed.trips.map(trip => trip[2]));
    regularPks.set(feed, !Object.keys(feed.calendars).length && groups.size === 3 &&
      ['PS','SS','NS'].every(id => groups.has(id)));
  }
  return regularPks.get(feed);
}

export function serviceRuns(feed: TimetableFeed, id: string, date: string) {
  const day = date.replaceAll('-', '');
  const changes = feed.exceptions[day];
  if (feed.provider === 'pks' && changes && (changes.PS === 1 || changes.SS === 1) &&
      Object.keys(changes).length === 1 && usesThreeGroups(feed) && serviceDay(date).holiday) {
    return id === 'NS';
  }
  const exception = changes?.[id];
  if (exception) return exception === 1;
  const row = feed.calendars[id];
  const weekday = (new Date(date + 'T12:00:00Z').getUTCDay()+6)%7;
  if (!row || row.start > day || row.end < day || row.days?.[weekday] !== '1') return false;
  // ZTM's original Q4 feed overlaps a non-school Thursday with Christmas Eve.
  if (feed.provider === 'mpk' && day === '20261224' && !changes && row.days === '1111000' &&
      row.start === '20261223' && row.end === '20261231' &&
      Object.values(feed.calendars).some(c=>c.start==='20261224' && c.end==='20261227' && c.days==='1111111')) return false;
  return true;
}
