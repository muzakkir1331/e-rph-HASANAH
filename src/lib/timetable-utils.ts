import { JadualSlot } from '@/types/erph';
import { dropdownOptions } from '@/lib/rpt-helper';

export interface TimetablePeriod {
  index: number;
  number: number;
  startMin: number;
  endMin: number;
  start24: string;
  end24: string;
  startFormatted: string;
  endFormatted: string;
}

export const TIMETABLE_START_MIN = 7 * 60 + 30; // 07:30 (450)
export const TIMETABLE_END_MIN = 14 * 60 + 30; // 14:30 (870)
export const TIMETABLE_STEP_MIN = 30;

function format24(totalMinutes: number): string {
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${String(h).padStart(2, '0')}${String(m).padStart(2, '0')}`;
}

function formatMalayTime(totalMinutes: number): string {
  const h24 = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  const matched = dropdownOptions.waktu.find((w) => {
    const parsed = parseTimeToMinutes(w.value);
    return parsed === totalMinutes;
  });
  if (matched) return matched.formatted;

  const mm = String(m).padStart(2, '0');
  if (h24 < 12) return `${String(h24).padStart(2, '0')}.${mm} PAGI`;
  if (h24 === 12) return `12.${mm} TGH HARI`;
  return `${String(h24 - 12).padStart(2, '0')}.${mm} PTG`;
}

/**
 * Menukar rentetan masa pelbagai format (cth: "08:3O PAGI", "09:30PAGI", "01.30 PTG", "14:30")
 * kepada jumlah minit dari tengah malam.
 */
export function parseTimeToMinutes(timeStr?: string): number | null {
  if (!timeStr) return null;
  const cleaned = timeStr
    .trim()
    .toUpperCase()
    .replace(/([0-9:.])O/g, '$10')
    .replace(/O([0-9:.])/g, '0$1');

  let hours: number | null = null;
  let minutes: number | null = null;

  const sepMatch = cleaned.match(/(\d{1,2})[:.](\d{2})/);
  if (sepMatch) {
    hours = parseInt(sepMatch[1], 10);
    minutes = parseInt(sepMatch[2], 10);
  } else {
    const compactMatch = cleaned.match(/^(\d{2})(\d{2})$/);
    if (compactMatch) {
      hours = parseInt(compactMatch[1], 10);
      minutes = parseInt(compactMatch[2], 10);
    }
  }

  if (hours === null || minutes === null || Number.isNaN(hours) || Number.isNaN(minutes)) {
    return null;
  }

  if (
    cleaned.includes('PTG') ||
    cleaned.includes('PETANG') ||
    cleaned.includes('PM') ||
    cleaned.includes('MLM') ||
    cleaned.includes('MALAM')
  ) {
    if (hours < 12) hours += 12;
  } else if (cleaned.includes('PAGI') || cleaned.includes('AM')) {
    if (hours === 12) hours = 0;
  } else if (cleaned.includes('TGH') || cleaned.includes('TENGAH')) {
    if (hours < 12) hours += 12;
  } else if (hours >= 1 && hours <= 6) {
    // Waktu persekolahan petang tanpa akhiran (01:00 - 06:30)
    hours += 12;
  }

  return hours * 60 + minutes;
}

/**
 * Menyelaraskan rentetan masa kepada format rasmi dropdown ("08.30 PAGI", "01.30 PTG", dll.).
 */
export function normalizeTimeToFormatted(timeStr: string): string {
  if (!timeStr) return timeStr;
  const mins = parseTimeToMinutes(timeStr);
  if (mins !== null) {
    const matched = dropdownOptions.waktu.find((w) => parseTimeToMinutes(w.value) === mins);
    if (matched) return matched.formatted;
  }
  return timeStr
    .trim()
    .replace(/([0-9:.])O/gi, '$10')
    .replace(/O([0-9:.])/gi, '0$1')
    .replace(/^(\d{1,2}):(\d{2})/, (_, h, m) => `${h.padStart(2, '0')}.${m}`);
}

export const TIMETABLE_PERIODS: TimetablePeriod[] = Array.from(
  { length: (TIMETABLE_END_MIN - TIMETABLE_START_MIN) / TIMETABLE_STEP_MIN },
  (_, index) => {
    const startMin = TIMETABLE_START_MIN + index * TIMETABLE_STEP_MIN;
    const endMin = startMin + TIMETABLE_STEP_MIN;
    return {
      index,
      number: index + 1,
      startMin,
      endMin,
      start24: format24(startMin),
      end24: format24(endMin),
      startFormatted: formatMalayTime(startMin),
      endFormatted: formatMalayTime(endMin),
    };
  }
);

export type TimelineCell =
  | { type: 'empty'; period: TimetablePeriod }
  | { type: 'slot'; colSpan: number; slot: JadualSlot; globalIndex: number };

export interface DayTimelineResult {
  cells: TimelineCell[];
  extraSlots: { slot: JadualSlot; globalIndex: number }[];
}

/**
 * Menyusun slot bagi satu hari ke dalam sel melintang 07:30 - 14:30 (30 minit setiap masa).
 */
export function buildDayTimelineCells(
  daySlots: { slot: JadualSlot; globalIndex: number }[]
): DayTimelineResult {
  const periodCount = TIMETABLE_PERIODS.length;

  const positioned = daySlots
    .map((item) => {
      const startMin = parseTimeToMinutes(item.slot.masa_mula);
      const endMin = parseTimeToMinutes(item.slot.masa_tamat);
      if (startMin === null || endMin === null || endMin <= startMin) {
        return { ...item, startCol: -1, colSpan: 0 };
      }
      if (endMin <= TIMETABLE_START_MIN || startMin >= TIMETABLE_END_MIN) {
        return { ...item, startCol: -1, colSpan: 0 };
      }
      const clampedStart = Math.max(startMin, TIMETABLE_START_MIN);
      const clampedEnd = Math.min(endMin, TIMETABLE_END_MIN);
      const startCol = Math.floor((clampedStart - TIMETABLE_START_MIN) / TIMETABLE_STEP_MIN);
      const endCol = Math.min(
        periodCount,
        Math.ceil((clampedEnd - TIMETABLE_START_MIN) / TIMETABLE_STEP_MIN)
      );
      const colSpan = Math.max(1, endCol - startCol);
      return { ...item, startCol, colSpan };
    })
    .sort((a, b) => {
      if (a.startCol !== b.startCol) return a.startCol - b.startCol;
      return (a.slot.slot_ke || 0) - (b.slot.slot_ke || 0);
    });

  const cells: TimelineCell[] = [];
  const extraSlots: { slot: JadualSlot; globalIndex: number }[] = [];
  let cursor = 0;

  for (const item of positioned) {
    if (item.startCol < 0 || item.startCol < cursor || item.startCol >= periodCount) {
      extraSlots.push({ slot: item.slot, globalIndex: item.globalIndex });
      continue;
    }

    while (cursor < item.startCol) {
      cells.push({ type: 'empty', period: TIMETABLE_PERIODS[cursor] });
      cursor++;
    }

    const safeSpan = Math.min(item.colSpan, periodCount - cursor);
    cells.push({
      type: 'slot',
      colSpan: safeSpan,
      slot: item.slot,
      globalIndex: item.globalIndex,
    });
    cursor += safeSpan;
  }

  while (cursor < periodCount) {
    cells.push({ type: 'empty', period: TIMETABLE_PERIODS[cursor] });
    cursor++;
  }

  return { cells, extraSlots };
}
