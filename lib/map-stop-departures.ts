import type {Departure,Stop} from '@/Panel/src/types';
import type {Vehicle} from '@/components/BusMap';
import type {MapStopDeparture} from '@/components/MapStopSheet';
import {stopDeparturesWithLiveVehicles} from './vehicle-stop-timing';
import {departureCountdown,departureIsPast} from './departure-display';
import {warsawDateIso} from './transit-time';
const dayFormatter=new Intl.DateTimeFormat('pl-PL',{weekday:'long',day:'numeric',month:'long',timeZone:'Europe/Warsaw'});
export function liveMapStopDepartures(rows:Departure[],vehicles:Vehicle[],stop?:Stop,now=Date.now()):Departure[]{
  const unique=new Map<string,Departure>();
  stopDeparturesWithLiveVehicles(rows,vehicles,stop,now).forEach(row=>unique.set(`${row.carrier?.id}:${row.id}`,row));
  return [...unique.values()];
}

export function formatMapStopDepartures(rows:Departure[],now:number):MapStopDeparture[]{
  let todayDate:string|undefined;
  return rows.filter(row=>{
    const time=row.realAtMs??row.plannedAtMs;
    return Number.isFinite(time)&&!departureIsPast(row,now,time!)&&!/(zjazd|zajezd|technicz|serwis|warsztat|deadhead)/i.test(`${row.line} ${row.direction}`);
  }).sort((a,b)=>(a.realAtMs??a.plannedAtMs??0)-(b.realAtMs??b.plannedAtMs??0)).slice(0,40).map(row=>{
    const time=row.realAtMs??row.plannedAtMs!;
    todayDate??=warsawDateIso(0,new Date(now));
    const dateIso=warsawDateIso(0,new Date(time));
    const today=dateIso===todayDate;
    return {id:`${row.carrier?.id}:${row.id}`,line:row.line,direction:row.direction,carrierName:row.carrier?.name,
      color:row.carrier?.id==='mpk'?'#ff7a00':row.carrier?.id==='marcel'?'#68c44a':'#14b8a6',
      time:today?departureCountdown(row,now):row.time,
      dateIso,day:today?'':dayFormatter.format(time),delayMinutes:row.delayMins??0};
  });
}

export function mapStopDepartureRows(rows:Departure[],vehicles:Vehicle[],now:number):MapStopDeparture[]{
  return formatMapStopDepartures(liveMapStopDepartures(rows,vehicles,undefined,now),now);
}
