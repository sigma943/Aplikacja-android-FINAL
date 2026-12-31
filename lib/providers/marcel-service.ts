import type {MarcelCourse, MarcelCourseStopPublic} from './marcel-timetable';
import {warsawDateIso} from '../transit-time';

// https://www.marcel-bus.pl/aktualnosci/267/2026-12-03
// Scheduled departures at the origin, in both directions. An absent date
// delegates to the daily API, an empty set means explicitly no service.
const schedules = new Map<string, Set<string>>();
function pair(city: string, days: number[], outbound: string, inbound = outbound) {
  for (const day of days) {
    const date = day === 1 ? '2027-01-01' : '2026-12-' + day;
    schedules.set(date + ':rzeszow:' + city, new Set(outbound.split(' ').filter(Boolean)));
    schedules.set(date + ':' + city + ':rzeszow', new Set(inbound.split(' ').filter(Boolean)));
  }
}
function holidaySchedule(city: string, weekdays: [string,string], christmasEve: [string,string], newYearsEve: [string,string]) {
  pair(city, [23,28,29,30], ...weekdays);
  pair(city, [24], ...christmasEve);
  pair(city, [25], '');
  pair(city, [26,1], '1200 1400 1700 1900');
  pair(city, [31], ...newYearsEve);
}
holidaySchedule('jaslo',
  ['0535 0625 0705 0815 1030 1100 1140 1310 1340 1505 1720 1850 2025 2130','0430 0500 0600 0750 0905 0945 1100 1140 1235 1310 1520 1615 1810 1935'],
  ['0705 0950 1235 1505','0705 0945 1235 1520'],
  ['0535 0705 0815 1000 1100 1140 1310 1505','0500 0730 0815 0945 1100 1235 1310 1520']);
holidaySchedule('krosno',
  ['0500 0630 0730 1000 1200 1320 1415 1520 1610 1730 1830 2030 2130','0450 0600 0645 0840 1020 1140 1340 1520 1630 1730 1830 1930 2030'],
  ['0730 1000 1200 1520','0740 0940 1230 1440'],
  ['0500 0730 0900 1000 1100 1240 1320 1520','0520 0740 0840 0940 1100 1230 1340 1520']);
holidaySchedule('mielec',
  ['0500 0705 0800 0920 1010 1240 1335 1425 1520 1630 1810 1930 2030 2130','0520 0600 0715 0930 1030 1130 1220 1430 1525 1620 1710 1830 1940 2100'],
  ['0705 1010 1240 1520','0715 1030 1220 1525'],
  ['0500 0705 0800 1010 1140 1240 1335 1520','0520 0715 0840 0930 1030 1220 1340 1525']);
holidaySchedule('sanok',
  ['0440 0620 0820 0955 1110 1310 1420 1515 1620 1820 1920 2115','0420 0600 0650 0900 1100 1210 1345 1545 1630 1730 1850 2130'],
  ['0730 0955 1230 1515','0730 1010 1210 1545'],
  ['0535 0730 1045 1230 1310 1515','0510 0730 1010 1210 1345 1545']);
holidaySchedule('stalowa wola',
  ['0450 0630 0820 0930 1050 1130 1300 1410 1520 1610 1725 1830 2030 2130','0445 0600 0640 0845 1045 1140 1300 1400 1520 1610 1715 1830 1930 2030'],
  ['0735 1000 1300 1520','0730 1000 1300 1520'],
  ['0530 0735 0820 1000 1050 1200 1300 1520','0535 0730 0845 1000 1045 1220 1300 1520']);
holidaySchedule('tarnobrzeg',
  ['0500 0600 0700 0820 0945 1045 1135 1310 1400 1515 1620 1710 1830 2030 2130','0445 0600 0710 0810 0910 1100 1145 1245 1315 1410 1510 1600 1830 1930 2030'],
  ['0740 0945 1220 1515','0710 1000 1245 1510'],
  ['0500 0740 0900 1045 1135 1220 1310 1545','0530 0710 0910 1000 1100 1245 1340 1510']);
for (const city of ['lublin', 'rymanow zdroj', 'polanczyk']) pair(city, [24,25,26,31,1], '');
pair('polanczyk', [27], '');
pair('polanczyk', [28,29,30], '0905', '1324');
pair('lublin', [27], '1310 1420', '0645 1800');
pair('lublin', [28,29,30], '0600 1310', '0645 1520');
pair('rymanow zdroj', [27,28,29,30], '0915', '1135');

function normalize(value: unknown) {
  return String(value ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/ł/g, 'l').replace(/rymanow\s*[-–—]\s*zdroj/g, 'rymanow zdroj').replace(/\s+/g,' ').trim();
}

function serviceDate(value: unknown) {
  const raw = String(value ?? '').trim();
  if (/^\d{10}(?:\d{3})?$/.test(raw)) return warsawDateIso(0, new Date(Number(raw) * (raw.length === 10 ? 1000 : 1)));
  if (/T.*(?:Z|[+-]\d\d:?\d\d)$/i.test(raw) && Number.isFinite(Date.parse(raw))) return warsawDateIso(0, new Date(raw));
  const iso = /^(\d{4})-?(\d{2})-?(\d{2})(?:$|[ T])/.exec(raw);
  if (iso) return iso.slice(1).join('-');
  const pl = /^(\d{2})[./-](\d{2})[./-](\d{4})(?:$|[ T])/.exec(raw);
  return pl?.slice(1).reverse().join('-');
}

// Keep unmarked courses from the requested day. Ticket availability is not service status.
export function marcelCourseActive(course: MarcelCourse, date: string) {
  const day = serviceDate(course.data);
  if (day && day !== date) return false;
  const row = course as Record<string,unknown>;
  if ([row.odwolany,row.anulowany,row.cancelled,row.canceled].some(v => /^(true|tak|1)$/i.test(String(v)))) return false;
  return ![row.statusKursu,row.status].some(v => /^(odwolany|anulowany|cancelled|canceled)$/.test(normalize(v)));
}

function clock(value: unknown) {
  const time = /^([01]?\d|2[0-3]):?([0-5]\d)(?::[0-5]\d)?$/.exec(String(value ?? '').trim());
  return time && time[1].padStart(2,'0') + time[2];
}

export function marcelCourseRuns(course: MarcelCourse, date: string, points: MarcelCourseStopPublic[]) {
  if (!marcelCourseActive(course,date)) return false;
  if (date < '2026-12-23') return true;
  const first = points[0], last = points[points.length - 1];
  const parts = normalize(course.nazTr || first?.nazTr).split(/\s*(?:->|[>→–—-])\s*/);
  const from = normalize(first?.nazMi) || (parts.length > 1 ? parts[0] : '');
  const to = normalize(last?.nazMi) || (parts.length > 1 ? parts[parts.length-1] : '');
  // Through route suspended from 31 Dec (operator notice of 28 Dec 2026).
  if ((from === 'lublin' && to === 'rymanow zdroj') || (to === 'lublin' && from === 'rymanow zdroj')) {
    return date < '2026-12-31' && (date < '2026-12-24' || date > '2026-12-26');
  }
  const times = schedules.get(date + ':' + from + ':' + to);
  if (!times) return true;
  if (!times.size) return false;
  const start = clock(first?.godz) || clock(course.godz);
  return !start || times.has(start);
}
