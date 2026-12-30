'use client';

import {useJourneyReducedMotion} from '@/lib/journey-motion';
import {useRef,useState} from 'react';
import {warsawDateIso} from '../lib/transit-time';
import {useForegroundRefresh} from '../lib/use-foreground-refresh';
import ServiceDayBadge from './ServiceDayBadge';
import {useDialogFocus} from '@/lib/use-dialog-focus';

import { AnimatePresence, motion } from 'motion/react';
import CarrierBusIcon from './CarrierBusIcon';
import { Bus, Check, X } from 'lucide-react';
import type { TransportProviderId } from '@/lib/pks-client';

export type TransportOption = {
  id: TransportProviderId;
  label: string;
  color: string;
  enabled: boolean;
  type: 'bus' | 'train';
  iconVariant: 'mpk_rzeszow' | 'marcel' | 'default_bus' | 'IC' | 'EIC' | 'EIP';
};

type TransportSelectorPanelProps = {
  open: boolean;
  options: TransportOption[];
  selectedIds: TransportProviderId[];
  onClose: () => void;
  onToggle: (providerId: TransportProviderId) => void;
  onApply: () => void;
  isDark: boolean;
  themeMode?: string;
  transparentUI?: boolean;
};

const providerMeta: Record<string, { name: string; image: string }> = {
  pks: { name: 'PKS Rzeszów', image: '/dodaj/pks.png' },
  mpk_rzeszow: { name: 'MPK Rzeszów', image: '/dodaj/mpk-rzeszow.png' },
  marcel: { name: 'Marcel', image: '/dodaj/marcel.png' },
};

function panelTheme(isDark: boolean, themeMode?: string, transparentUI = false) {
  const glass = transparentUI ? 'backdrop-blur-2xl backdrop-saturate-150' : '';

  if (themeMode === 'dark-oled' || themeMode === 'dark-cosmos') {
    return {
      shell: `border-white/10 ${transparentUI ? 'bg-[#141d26]/62' : 'bg-[#080c10]/98'} text-white ${glass}`,
      header: 'border-white/10',
      sub: 'text-slate-300',
      cardBase: 'bg-white/[0.035]',
      cardIdle: 'border-white/12 hover:bg-white/[0.06]',
      close: 'bg-white/10 text-slate-200 hover:bg-white/15',
      section: 'text-white',
      footer: 'border-white/10',
    };
  }

  if (themeMode === 'light-pink') {
    return {shell:`border-pink-300/30 ${transparentUI?'bg-[#ffb8db]/84':'bg-[#ffd1e8]'} text-[#57153c] ${glass}`,header:'border-pink-200',sub:'text-[#832557]',cardBase:'bg-pink-100/70',cardIdle:'border-pink-200 hover:bg-pink-100',close:'bg-pink-100 text-pink-800 hover:bg-pink-200',section:'text-[#57153c]',footer:'border-pink-200'};
  }
  if (themeMode === 'dark-pink') {
    return {
      shell: `border-pink-300/18 ${transparentUI ? 'bg-[#35202d]/64' : 'bg-[#35202d]/98'} text-[#fff2f8] ${glass}`,
      header: 'border-pink-300/18', sub: 'text-[#dfbccf]', cardBase: 'bg-white/[0.045]',
      cardIdle: 'border-pink-200/14 hover:bg-white/[0.075]', close: 'bg-white/10 text-pink-100 hover:bg-white/15',
      section: 'text-pink-50', footer: 'border-pink-300/18',
    };
  }

  if (themeMode === 'light-warm') {
    return {
      shell: `border-[#cfc89f] ${transparentUI ? 'bg-[#f8f2e4]/64' : 'bg-[#f8f2e4]/97'} text-[#2f2a1f] ${glass}`,
      header: 'border-[#d8cfaa]',
      sub: 'text-[#6d674f]',
      cardBase: 'bg-white/45',
      cardIdle: 'border-[#d3c99f] hover:bg-white/70',
      close: 'bg-[#e7ddbd] text-[#5d563f] hover:bg-[#ddd1aa]',
      section: 'text-[#2f2a1f]',
      footer: 'border-[#d8cfaa]',
    };
  }

  if (!isDark) {
    return {
      shell: `border-slate-200 ${transparentUI ? 'bg-white/64' : 'bg-white/97'} text-slate-950 ${glass}`,
      header: 'border-slate-200',
      sub: 'text-slate-600',
      cardBase: 'bg-slate-50',
      cardIdle: 'border-slate-200 hover:bg-white hover:border-slate-300',
      close: 'bg-slate-100 text-slate-600 hover:bg-slate-200',
      section: 'text-slate-950',
      footer: 'border-slate-200',
    };
  }

  return {
    shell: `border-white/10 ${transparentUI ? 'bg-[#1b2937]/58' : 'bg-[#071017]/96'} text-white ${glass}`,
    header: 'border-white/10',
    sub: 'text-slate-300',
    cardBase: 'bg-white/[0.04]',
    cardIdle: 'border-white/12 hover:bg-white/[0.07]',
    close: 'bg-white/10 text-slate-200 hover:bg-white/15',
    section: 'text-white',
    footer: 'border-white/10',
  };
}

export default function TransportSelectorPanel({
  open,
  options,
  selectedIds,
  onClose,
  onToggle,
  onApply,
  isDark,
  themeMode,
  transparentUI = false,
}: TransportSelectorPanelProps) {
  const reduced=useJourneyReducedMotion();
  const [today,setToday] = useState(()=>warsawDateIso());
  useForegroundRefresh('carrier-day',async()=>setToday(warsawDateIso()),30_000,open,40,false);
  const dialog=useRef<HTMLDivElement>(null);
  useDialogFocus(dialog,open,onClose);
  const selectedSet = new Set(selectedIds);
  const selectedCount = selectedIds.length;
  const theme = panelTheme(isDark, themeMode, transparentUI);
  const busOptions = options.filter((option) => option.type === 'bus');
  const trainOptions = options.filter((option) => option.type === 'train');

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={reduced?false:{opacity:0}}
          animate={{ opacity: 1 }}
          exit={{opacity:reduced?1:0}} transition={{duration:reduced?0:.18}}
          className={`absolute inset-0 z-[120] flex items-end justify-center ${transparentUI ? 'bg-black/15' : 'bg-black/45 backdrop-blur-sm'} p-2 pb-[calc(86px+var(--safe-bottom))] md:items-center md:p-8`}
          onClick={onClose}
        >
          <motion.div
            initial={reduced?false:{opacity:0,y:28,scale:.985}}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduced?{opacity:1,y:0,scale:1}:{opacity:0,y:22,scale:.985}}
            transition={reduced?{duration:0}:{type:'spring',stiffness:360,damping:30}}
            ref={dialog}
            role="dialog" aria-modal="true" aria-label="Przewoźnicy"
            data-carrier-sheet data-glass={transparentUI ? 'on' : 'off'}
            onClick={(event) => event.stopPropagation()}
            className={`flex max-h-[calc(100dvh-96px-var(--safe-bottom))] w-full flex-col overflow-hidden rounded-[28px] border shadow-[0_28px_90px_rgba(0,0,0,0.45)] md:max-h-[min(720px,calc(100dvh-64px))] md:max-w-[600px] ${theme.shell}`}
          >
            <div className={`flex items-start justify-between gap-3 px-5 pb-2 pt-5 md:px-6 md:pt-6 ${theme.header}`}>
              <div className="min-w-0">
                <h2 className="text-xl font-bold tracking-tight md:text-2xl">Przewoźnicy</h2>
                <p className={`mt-1 max-w-[520px] text-xs leading-relaxed md:text-sm ${theme.sub}`}>
                  Autobusy widoczne na mapie
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-colors ${theme.close}`}
                aria-label="Zamknij panel przewoźników"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto px-5 py-3 md:px-6 md:py-6">
              <div className="grid grid-cols-3 gap-2.5 py-1 sm:gap-4" data-carrier-grid>
                {busOptions.map(option => {
                  const selected = selectedSet.has(option.id);
                  const name = providerMeta[option.id]?.name || option.label;
                  const label = option.id === 'mpk_rzeszow' ? 'MPK' : option.id === 'marcel' ? 'M' : 'PKS';
                  return (
                    <motion.button key={option.id} type="button" disabled={!option.enabled}
                      aria-label={name} aria-pressed={selected} onClick={() => option.enabled && onToggle(option.id)}
                      whileTap={reduced?undefined:{scale:.96}}
                      data-interface-card className={`relative flex min-w-0 flex-col items-center overflow-hidden rounded-[20px] border px-2 pb-3 pt-3 text-center transition-colors disabled:opacity-40 ${theme.cardBase} ${selected ? 'ui-accent-border' : theme.cardIdle}`}
                      style={selected ? { backgroundColor: 'var(--pks-accent-soft)' } : undefined}>
                      <span className={`absolute right-2 top-2 flex h-5 w-5 items-center justify-center rounded-full border ${selected ? 'ui-accent-solid border-transparent' : 'border-current opacity-20'}`}>
                        {selected && <Check size={12} strokeWidth={3}/>}
                      </span>
                      <span className="mb-1 mt-2 block h-[68px] w-[48px] sm:h-[82px] sm:w-[58px]">
                        <CarrierBusIcon color={option.color} label={label}/>
                      </span>
                      <span className={`mt-2 min-h-7 text-[12px] font-semibold leading-tight sm:min-h-5 sm:text-sm ${theme.section}`}>{name}</span>
                      <span className={`mt-1.5 text-[10px] sm:text-xs ${selected ? 'ui-accent-text' : theme.sub}`}>{selected ? 'Na mapie' : 'Ukryty'}</span>
                      <ServiceDayBadge date={today} provider={option.id}/>
                    </motion.button>
                  );
                })}
              </div>

              {trainOptions.length > 0 && (
                <>
                  <h3 className={`mb-3 mt-7 flex items-center gap-2 text-base font-black tracking-tight md:mb-4 md:mt-9 md:text-xl ${theme.section}`}>
                    <span className="flex h-8 w-8 items-center justify-center rounded-2xl bg-[#1d4ed8]/16 text-[#1d4ed8] md:h-9 md:w-9">
                      <Bus className="h-[18px] w-[18px] md:h-5 md:w-5" />
                    </span>
                    Kolej
                  </h3>
                  <div className="flex flex-wrap gap-2 sm:grid sm:grid-cols-3 sm:gap-5 md:gap-8">
                    {trainOptions.map((option) => {
                      const isSelected = selectedSet.has(option.id);
                      const meta = providerMeta[option.id] || { name: option.label, image: '/train-icons/IC.svg' };

                      return (
                        <button
                          key={option.id}
                          type="button"
                          disabled={!option.enabled}
                          onClick={() => option.enabled && onToggle(option.id)}
                          className={`group w-[calc(25%-0.375rem)] min-w-0 text-center transition-transform active:scale-[0.985] sm:w-auto ${
                            option.enabled ? 'cursor-pointer' : 'cursor-not-allowed opacity-50'
                          }`}
                        >
                          <div
                            data-interface-card className={`relative aspect-square overflow-hidden rounded-[14px] border transition-all sm:aspect-[1.24] sm:rounded-[22px] ${theme.cardBase} ${
                              isSelected
                                ? 'shadow-[0_20px_48px_rgba(0,0,0,0.22)]'
                                : theme.cardIdle
                            }`}
                            style={{
                              borderColor: isSelected ? 'var(--pks-accent)' : undefined,
                              boxShadow: isSelected
                                ? '0 18px 46px var(--pks-accent-soft), inset 0 0 0 1px var(--pks-accent-border)'
                                : undefined,
                            }}
                          >
                            <img
                              src={meta.image}
                              alt=""
                              className="h-full w-full bg-white object-contain p-4 transition-transform duration-300 group-hover:scale-[1.025]"
                              draggable={false}
                            />
                            <div className="absolute inset-0 bg-gradient-to-t from-black/20 via-transparent to-white/4" />
                            {isSelected && (
                              <div
                                className="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full text-white shadow-lg sm:right-3 sm:top-3 sm:h-9 sm:w-9"
                                style={{ backgroundColor: 'var(--pks-accent)', color: 'var(--pks-accent-on)' }}
                              >
                                <Check className="h-3 w-3 stroke-[3] sm:h-5 sm:w-5" />
                              </div>
                            )}
                          </div>
                          <div className={`mt-1.5 truncate text-[11px] font-black tracking-tight sm:mt-4 sm:text-lg md:text-xl ${theme.section}`}>
                            {meta.name}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
            </div>

            <div className={`flex justify-end px-5 pb-5 pt-2 md:px-6 md:pb-6 ${theme.footer}`}>
              <button
                type="button"
                onClick={onApply}
                aria-label="Zastosuj wybór przewoźników"
                className="inline-flex h-12 w-full items-center justify-center rounded-2xl ui-accent-solid px-7 text-sm font-semibold shadow-lg transition-transform hover:scale-[1.01] active:scale-[0.99] md:w-auto md:min-w-44"
              >
                Zastosuj ({selectedCount})
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
