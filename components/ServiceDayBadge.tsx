import {CalendarDays, CalendarHeart, GraduationCap, PartyPopper, TreePine} from 'lucide-react';
import {carrierDayLabel, serviceDay} from '../lib/service-day';

export default function ServiceDayBadge({date, provider, compact = false}: {
  date: string; provider?: string; compact?: boolean;
}) {
  const day = serviceDay(date);
  const label = provider ? carrierDayLabel(provider,date) : day.label;
  if (!label) return null;
  const Icon = day.newYearsEve ? PartyPopper : /^12-2[456]$/.test(date.slice(5)) ? TreePine :
    day.holiday ? CalendarHeart : day.working && day.schoolBreak ? GraduationCap : CalendarDays;
  return (
    <span data-service-date={date} title={label}
      className="ui-accent-text inline-flex max-w-full items-center justify-center gap-1 text-[11px] font-semibold leading-tight">
      <Icon aria-hidden="true" size={compact ? 12 : 14} className="shrink-0"/>
      <span className={compact ? 'sr-only' : undefined}>{label}</span>
    </span>
  );
}
