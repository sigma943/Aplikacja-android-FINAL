import type {Journey,JourneyLeg} from '../journey-planner';
import {warsawDateIso} from '../transit-time';
import {serviceDay} from '../service-day';
import {withRequestDeadline} from '../request-deadline';
import {fetchPksTimetableClient,pksDayFilter} from './pks-departures';

// The three-group PKS GTFS does not contain individual exclusions (l, S, b...).
// Check only boarding platforms in proposed journeys. An unavailable or ambiguous
// platform is not evidence that a bus has been cancelled.
export async function checkSpecialPksJourneys(journeys:Journey[],signal:AbortSignal) {
  const boards = new Map<string,Promise<(line:string,time:number,trip?:string)=>boolean>>();
  let uncertain = false;
  async function allows(leg:JourneyLeg) {
    if (leg.provider !== 'pks') return true;
    const planned = leg.scheduledDeparture ?? leg.departure;
    const date = warsawDateIso(0,new Date(planned));
    if (!serviceDay(date).label) return true;
    const points = leg.from.pksStopPoints?.length ? leg.from.pksStopPoints : [leg.from];
    if (points.length !== 1 || !points[0].areaId || !points[0].code) {
      uncertain = true;
      return true;
    }
    const areaId = points[0].areaId, code = points[0].code;
    const key = JSON.stringify([areaId,code,date]);
    if (!boards.has(key)) {
      if (boards.size >= 6) { uncertain = true; return true; }
      boards.set(key,withRequestDeadline(async () => {
        const table = await fetchPksTimetableClient(areaId,date);
        const excluded = new Set<string>();
        return pksDayFilter(table,date,code,areaId,excluded).accepts;
      },signal,4000));
    }
    try {
      return (await boards.get(key)!)(leg.line,planned,leg.course?.split(':')[1]);
    } catch {
      signal.throwIfAborted();
      uncertain = true;
      return true;
    }
  }
  const keep = await Promise.all(journeys.map(async journey=>(await Promise.all(journey.legs.map(allows))).every(Boolean)));
  return {journeys:journeys.filter((_,i)=>keep[i]),uncertain};
}
