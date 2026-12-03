import { PeriodPreset } from '../types';

export function formatBRL(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safe);
}

export function formatKM(value: number, decimals = 0): string {
  const safe = Number.isFinite(value) ? value : 0;
  return `${new Intl.NumberFormat('pt-BR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(safe)} km`;
}

export function formatNumberBR(value: number, decimals = 2): string {
  const safe = Number.isFinite(value) ? value : 0;
  return new Intl.NumberFormat('pt-BR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(safe);
}

export function formatKmPerL(value: number | null): string {
  if (value === null || !Number.isFinite(value) || value <= 0) {
    return '— km/L';
  }
  return `${formatNumberBR(value, 1)} km/L`;
}

export function formatHours(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '0h';
  const hrs = Math.floor(value);
  const mins = Math.round((value - hrs) * 60);
  if (mins === 0) return `${hrs}h`;
  return `${hrs}h ${mins.toString().padStart(2, '0')}m`;
}

export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function shiftDateISO(daysDelta: number, baseDate?: Date): string {
  const d = baseDate ? new Date(baseDate) : new Date();
  d.setDate(d.getDate() + daysDelta);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function formatDateBR(isoDate: string): string {
  if (!isoDate) return '';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function formatShortDateBR(isoDate: string): string {
  if (!isoDate) return '';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}`;
}

export function getPeriodRange(
  preset: PeriodPreset,
  customStart?: string,
  customEnd?: string
): { start: string; end: string } {
  const today = getTodayISO();
  if (preset === 'hoje') {
    return { start: today, end: today };
  }
  if (preset === 'semana') {
    const now = new Date();
    const dayOfWeek = now.getDay(); // 0 Sun .. 6 Sat
    const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
    const monday = shiftDateISO(diffToMonday, now);
    return { start: monday, end: today };
  }
  if (preset === 'mes') {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    return { start: `${y}-${m}-01`, end: today };
  }
  if (preset === 'personalizado') {
    return {
      start: customStart || shiftDateISO(-30),
      end: customEnd || today,
    };
  }
  return { start: '2000-01-01', end: '2099-12-31' };
}

export function isDateInRange(date: string, start: string, end: string): boolean {
  if (!date) return false;
  return date >= start && date <= end;
}
