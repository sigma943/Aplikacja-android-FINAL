import {lineSuspended,serviceDay} from '../service-day';
import {isJourneyRunning,pksSymbols} from './pks-service';
import {warsawDateIso, warsawTimeMs} from '../transit-time';
import {requestEinfoJson} from '../transport/http';
import {pksPhysicalPlatform} from '../pks-terminal-timetable';
import {loadPksGtfs,pksGtfsIndex,peekPksGtfs} from '../pks-gtfs-runtime';
import {pksGtfsCovers,pksGtfsDepartures,pksGtfsTerminalStopIds} from '../pks-gtfs';
import {mergePksDirectionLabels} from '../pks-direction-labels';

const departureKey = (row:Record<string,any>) => row.line_name+':'+Date.parse(row.timetable_time);
function processTimetable(ttData: any, dayIso: string, codeToCompare: string,areaId?:string,excluded?:Set<string>,schoolOnly?:Set<string>) {
  if (!ttData?.items) return [];
  const mapped: any[] = [];
  const normalizedCode = String(codeToCompare || '').trim();
  const normalizedCodeNumber = parseInt(normalizedCode, 10);
  ttData.items.forEach((item: any) => {
    item.journeys?.forEach((journey: any) => {
      journey = {...journey, legends:pksSymbols(journey.legends ?? journey.symbols ?? journey.legend ?? [])};
      const journeyCode = pksPhysicalPlatform(areaId,item.line_name,item.description,journey);
      const journeyCodeNumber = parseInt(journeyCode, 10);
      const isMatch =
        journeyCode === normalizedCode ||
        (!Number.isNaN(journeyCodeNumber) &&
          !Number.isNaN(normalizedCodeNumber) &&
          journeyCodeNumber === normalizedCodeNumber);

      if (isMatch) {
        const time = warsawTimeMs(dayIso,journey.time);
        if (!Number.isFinite(time)) return;
        if (lineSuspended('pks',String(item.line_name),dayIso) || !isJourneyRunning(journey.legends || [],dayIso)) {
          const key = item.line_name+':'+time;
          // A school trip and its non-school replacement can share a minute.
          const symbols:string[] = journey.legends;
          if (!excluded?.has(key) && symbols.includes('S') &&
              !lineSuspended('pks',String(item.line_name),dayIso) &&
              isJourneyRunning(symbols.filter(c=>c!=='S'),dayIso)) schoolOnly?.add(key);
          else if (!symbols.includes('S') || !isJourneyRunning(symbols.filter(c=>c!=='S'),dayIso)) schoolOnly?.delete(key);
          excluded?.add(key);
          return;
        }
        mapped.push({
          journey_id: journey.journey_id,
          timetable_time: new Date(time).toISOString(),
          past: false,
          deviation: null,
          legends: journey.legends,
          route_description: item.description,
          line_name: item.line_name,
          vias: item.vias,
          operator_short_name: journey.operator,
        });
      }
    });
  });
  // Two variants can share one minute. A valid alternative always wins.
  if (excluded) for (const row of mapped) excluded.delete(departureKey(row));
  return mapped;
}

const pksTimetables = new Map<string, { expires: number; promise: Promise<any> }>();

export function fetchPksTimetableClient(areaId: string, day: string) {
  const key = areaId + ':' + day;
  const cached = pksTimetables.get(key);
  if (cached && cached.expires > Date.now()) return cached.promise;
  const promise = requestEinfoJson<any>('stop-point-timetable/' + encodeURIComponent(areaId) + '?day=' + day, {headers:{Accept:'application/json'}})
    .then(data => { if (data.success === false || !Array.isArray(data.items)) throw new Error('Nieprawidłowy rozkład PKS'); return data; })
    .catch(error => { pksTimetables.delete(key); throw error; });
  if (pksTimetables.size > 200) pksTimetables.delete(pksTimetables.keys().next().value!);
  pksTimetables.set(key, {expires:Date.now()+300_000,promise});
  return promise;
}

// An incomplete platform response cannot cancel a dated GTFS departure.
export function pksDayFilter(table:any,date:string,code:string,areaId:string|undefined,excluded:Set<string>) {
  const schoolOnly = new Set<string>();
  const rows = processTimetable(table,date,code,areaId,excluded,schoolOnly);
  const day = serviceDay(date);
  const accepts = (line:string,time:number,trip?:string) => {
    const key = line+':'+time;
    if (!excluded.has(key)) return true;
    if (!trip || !schoolOnly.has(key) || !day.working || !day.schoolBreak) return false;
    const feed = peekPksGtfs?.();
    return feed?.exceptions[date.replaceAll('-','')]?.PW === 1 &&
      feed.trips.some(([id,name,service])=>id===trip && name===line && service==='PW');
  };
  return {rows,accepts};
}

async function fetchLegacyDepartures(stopId: string, areaId?: string, code?: string, dateIso?: string, excluded=new Set<string>(),filters=new Map<string,(line:string,time:number,trip?:string)=>boolean>()) {
  const today = warsawDateIso();
  const days = dateIso ? [dateIso] : [today, warsawDateIso(1)];
  const boardId=areaId==='1937'&&code==='4'?'3731':areaId==='1937'&&code==='10'?'3744':stopId;
  const wantsBoard = days.includes(today) && !boardId.startsWith('terminal:');
  const hasTimetable = Boolean(areaId && code);
  const [board, ...tables] = await Promise.allSettled([
    wantsBoard ? requestEinfoJson<any>('its/infoboard/nearest-departures/' + encodeURIComponent(boardId), {headers:{Accept:'application/json'}})
      .then(data => { if (!Array.isArray(data.journeys)) throw new Error('Nieprawidłowa tablica PKS'); return data; }) : Promise.resolve({journeys:[]}),
    ...(hasTimetable ? days.map(day => fetchPksTimetableClient(areaId!, day)) : []),
  ]);
  if (!hasTimetable && !wantsBoard) throw new Error('Brak identyfikatora rozkładu PKS dla tego dnia');
  const failedTables = tables.some(result => result.status === 'rejected');
  if ((board.status === 'rejected' || !wantsBoard) && (!hasTimetable || failedTables)) throw new Error('Nie udało się pobrać rozkładu PKS');
  let live = board.status === 'fulfilled' ? board.value.journeys.map((journey: any) => {
    const raw = String(journey.timetable_time || '');
    const match = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})$/.exec(raw);
    const ms = match ? warsawTimeMs(match[1], match[2]) : Date.parse(raw);
    return {...journey, provider_id:'pks', timetable_time: Number.isFinite(ms) ? new Date(ms).toISOString() : ''};
  }) : [];
  const scheduled = tables.flatMap((result,index) => {
    if(result.status !== 'fulfilled')return [];
    const day = days[index];
    const filter = pksDayFilter(result.value,day,code!,areaId,excluded);
    filters.set(day,filter.accepts);
    return filter.rows;
  });
  live=live.filter((row:any)=>{
    const ms=Date.parse(row.timetable_time);
    if(!Number.isFinite(ms)||excluded.has(departureKey(row)))return false;
    const day=warsawDateIso(0,new Date(ms));
    return !lineSuspended('pks',String(row.line_name),day) &&
      filters.get(day)?.(row.line_name,ms)!==false && isJourneyRunning(row.legends ?? row.symbols ?? row.legend ?? [],day);
  });
  // A technical infoboard can contain several physical bays. Keep live delays
  // only for courses present in this bay's corrected, date-filtered timetable.
  if(areaId==='1937'&&hasTimetable){
    live=live.filter((row:any)=>scheduled.some(s=>String(s.line_name)===String(row.line_name)&&s.timetable_time===row.timetable_time
      &&String(s.journey_id)===String(row.journey_id)));
  }
  const journeys = [...live];
  for (const journey of scheduled) {
    const duplicates = live.filter((row: any) => row.line_name === journey.line_name && row.route_description === journey.route_description && row.timetable_time === journey.timetable_time);
    if (!duplicates.length) journeys.push(journey);
    else {
      // Rural boards often omit both deviation and journey_id. Retain the
      // timetable's course identity so live vehicle telemetry can correct it.
      // Only a unique scheduled course may supply the missing identity.
      const matches = scheduled.filter(row => row.line_name === journey.line_name && row.route_description === journey.route_description && row.timetable_time === journey.timetable_time);
      if (new Set(matches.map(row => String(row.journey_id ?? '')).filter(Boolean)).size === 1) {
        for (const row of duplicates) row.journey_id ??= journey.journey_id;
      }
    }
  }
  return {journeys: journeys.filter((journey: any) => {
    const ms = Date.parse(journey.timetable_time);
    return Number.isFinite(ms) && (dateIso ? warsawDateIso(0,new Date(ms)) === dateIso : ms >= Date.now()-900_000 && ms <= Date.now()+86400_000);
  }).sort((a: any,b: any) => Date.parse(a.timetable_time)-Date.parse(b.timetable_time)),
  warning: failedTables || (hasTimetable && board.status === 'rejected') ? 'PKS: część danych niedostępna; pokazano dostępny rozkład.' : undefined};
}

export async function fetchDeparturesClient(stopId:string,areaId?:string,code?:string,dateIso?:string){
 if(typeof window==='undefined')return fetchLegacyDepartures(stopId,areaId,code,dateIso);
 const feed=await loadPksGtfs(dateIso),days=dateIso?[dateIso]:[warsawDateIso(),warsawDateIso(1)];
 if(!feed||!days.every(day=>pksGtfsCovers(feed,day)))return fetchLegacyDepartures(stopId,areaId,code,dateIso);
 const index=pksGtfsIndex(undefined,feed);
 const canonical=stopId.startsWith('gtfs:')?index?.canonicalByGtfsId?.get(stopId.slice(5)):undefined;
 // A GTFS alias can still have a real PKS platform and dated legends.
 const point=index?.stops?.[canonical||stopId];
 if(point?.areaId && point.code && !point.areaId.startsWith('gtfs:') &&
    (!areaId || areaId.startsWith('gtfs:') || areaId===point.areaId && !code)){
   areaId=point.areaId;
   code=point.code;
 }
 let ids=index?.byStop[canonical||stopId];
 if(!ids&&stopId.startsWith('gtfs:')&&feed.stops[stopId.slice(5)])ids=[stopId.slice(5)];
 ids??=pksGtfsTerminalStopIds(feed,areaId,code)??undefined;
 if(!ids)return stopId.startsWith('gtfs:')?{journeys:[],warning:undefined}:fetchLegacyDepartures(stopId,areaId,code,dateIso);
 const excluded=new Set<string>();
 const filters=new Map<string,(line:string,time:number,trip?:string)=>boolean>();
 const legacy=stopId.startsWith('gtfs:')&&(!areaId||!code||areaId.startsWith('gtfs:'))?null:await fetchLegacyDepartures(canonical||stopId,areaId,code,dateIso,excluded,filters).catch(()=>null);
 const managed=new Set(feed.managedLines||feed.trips.map(t=>t[1]));
 const scheduled=days.flatMap(day=>pksGtfsDepartures(feed,ids,day)
  .filter(row=>filters.get(day)?.(row.line_name,Date.parse(row.timetable_time),row.trip_id)!==false));
 const rows=mergePksDirectionLabels(scheduled,legacy?.journeys||[]);
 rows.push(...(legacy?.journeys||[]).filter((row:any)=>!managed.has(String(row.line_name))));
 return {journeys:rows.filter(row=>dateIso||Date.parse(row.timetable_time)>=Date.now()-900_000&&Date.parse(row.timetable_time)<=Date.now()+86400_000).sort((a,b)=>Date.parse(a.timetable_time)-Date.parse(b.timetable_time)),warning:legacy?.warning};
}

export {isJourneyRunning};
export {processTimetable};
export {pksTimetables};
