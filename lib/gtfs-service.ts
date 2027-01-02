import catalog from './pks-service-legends.json';
import {isJourneyRunning} from './providers/pks-service';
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

// The operator publishes exclusions which are not always in calendar_dates.
// Index by both endpoints, departure minute and calendar group, never by line alone.
const rules:Record<string,string> = catalog.rules;
const endpoints = new WeakMap<TimetableFeed,Map<number,string>>();
const place = (name:string) => name.toLowerCase().replace(/\s+\d+$/,'').replace(/[^a-ząćęłńóśźż0-9]/g,'');
export function excludedPksTrip(feed:TimetableFeed,date:string,line:string,start:number,patternId:number,service:string,trip:string){
  if(feed.provider!=='pks')return false;
  const supplied = feed.tripLegends?.[trip];
  if(supplied?.length && !isJourneyRunning(supplied,date))return true;
  if(date<catalog.validFrom || date>catalog.validUntil)return false;
  const group = service==='PW'||service.startsWith('PS_D')?'PS':service==='NR'?'NS':service;
  if(!['PS','SS','NS'].includes(group))return false;
  let cache=endpoints.get(feed);
  if(!cache){cache=new Map();endpoints.set(feed,cache);}
  let route=cache.get(patternId);
  if(!route){
    const pattern=feed.patterns[patternId];
    if(!pattern?.length)return false;
    route=[pattern[0],pattern[pattern.length-1]].map(call=>place(feed.stops[call[0]]?.name||'')).join('|');
    cache.set(patternId,route);
  }
  const symbols=rules[[line,route,start/60,group].join('|')];
  return Boolean(symbols && !isJourneyRunning(symbols,date));
}
