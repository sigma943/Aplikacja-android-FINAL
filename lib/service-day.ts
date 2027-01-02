// Service dates are local YYYY-MM-DD values from transit-time (Europe/Warsaw).
const fixedHolidays: Record<string, string> = {
  '01-01': 'Nowy Rok', '01-06': 'Trzech Króli', '05-01': 'Święto Pracy',
  '05-03': 'Święto Konstytucji 3 Maja', '08-15': 'Wniebowzięcie NMP',
  '11-01': 'Wszystkich Świętych', '11-11': 'Święto Niepodległości',
  '12-25': 'Boże Narodzenie', '12-26': 'Drugi dzień świąt',
};

// MEN, województwo podkarpackie. Extend regional winter dates with each school year.
const winterBreaks: Record<number, [string,string]> = {
  2026: ['02-16','03-01'],
  2027: ['01-18','01-31'],
};

// Gregorian computus. UTC midnight arithmetic avoids DST shifts in spring.
function easterSunday(year: number) {
  const a = year % 19, b = Math.floor(year / 100), c = year % 100;
  const d = Math.floor(b / 4), f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - c % 4) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  return Date.UTC(year, Math.floor(n / 31) - 1, n % 31 + 1);
}

const movableHolidays: Record<number,string> = {
  0: 'Wielkanoc', 1: 'Poniedziałek Wielkanocny', 49: 'Zielone Świątki', 60: 'Boże Ciało',
};

export function serviceDay(date: string) {
  const dt = new Date(date + 'T00:00:00Z');
  const year = dt.getUTCFullYear(), weekday = dt.getUTCDay(), md = date.slice(5);
  const easterOffset = (dt.getTime() - easterSunday(year)) / 86400000;
  const holiday = fixedHolidays[md] || movableHolidays[easterOffset] ||
    (md === '12-24' && year >= 2025 ? 'Wigilia' : '');
  const working = weekday >= 1 && weekday <= 5 && !holiday;
  const winter = winterBreaks[year];
  const christmasStart = new Date(Date.UTC(year, 11, 22)).getUTCDay() === 1 ? '12-22' : '12-23';
  const june21 = new Date(Date.UTC(year, 5, 21));
  const lastSchoolDay = june21.getTime() + (5 - june21.getUTCDay() + 7) % 7 * 86400000;
  const summerBreak = dt.getTime() > lastSchoolDay && md <= '08-31';
  const schoolBreak = md >= christmasStart || (easterOffset >= -3 && easterOffset <= 2) ||
    summerBreak || Boolean(winter && md >= winter[0] && md <= winter[1]);
  const newYearsEve = md === '12-31';
  const label = newYearsEve ? 'Sylwester' : holiday || (easterOffset === -1 ? 'Wielka Sobota' :
    working && schoolBreak ? 'Dzień bez nauki szkolnej' : '');
  return {weekday, holiday, working, summerBreak, schoolBreak, newYearsEve, easterOffset, label};
}

// Date-specific operator notices. Never carry a one-off suspension into another year.
export function lineSuspended(provider: string, line: string, date: string) {
  if (provider === 'pks') return line === '245' && (date === '2026-12-25' || date === '2027-01-01');
  return provider === 'mpk' && (line === '52' || line === '54') && date >= '2026-12-24' && date <= '2026-12-27';
}

export function carrierDayLabel(provider: string, date: string) {
  const day = serviceDay(date);
  if (provider === 'marcel') {
    if (date >= '2026-12-23' && date <= '2027-01-01') return day.newYearsEve ? 'Sylwester' : 'Rozkład świąteczny';
    return day.holiday || (day.newYearsEve ? day.label : '');
  }
  if (day.newYearsEve && day.working) return provider === 'pks' ? 'Sylwester · bez S i l' : 'Sylwester · bez nauki';
  if (day.holiday) return 'Rozkład świąteczny';
  return day.label;
}
