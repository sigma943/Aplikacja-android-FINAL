import {CalendarDays, CalendarHeart, GraduationCap, PartyPopper, TreePine} from 'lucide-react';
import {serviceDay} from '../lib/service-day';

export default function ServiceDayBadge({date}: {date: string}) {
  const day = serviceDay(date);
  if (!day.label) return null;
  const Icon = day.newYearsEve ? PartyPopper : /^12-2[456]$/.test(date.slice(5)) ? TreePine :
    day.holiday ? CalendarHeart : day.working && day.schoolBreak ? GraduationCap : CalendarDays;
  return (
    <span data-service-date={date} role="img" aria-label={day.label} className="ui-accent-text inline-flex items-center">
      <Icon aria-hidden="true" size={12} className="shrink-0"/>
    </span>
  );
}
