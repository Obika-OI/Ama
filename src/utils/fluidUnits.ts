import { setSafeJsonStorageItem, setSafeStorageItem } from './safeStorage';

export type FluidUnit = 'ml' | 'oz';

export const FLUID_UNIT_STORAGE_KEY = 'ama_fluid_unit';
export const ML_PER_OZ = 30;
export const NURSING_TIMER_STORAGE_KEY = 'ama_nursing_timer_v1';

export interface NursingTimerState {
  leftAccum: number;
  rightAccum: number;
  activeSide: 'left' | 'right' | null;
  startedAtMs: number | null;
}

export function getStoredFluidUnit(): FluidUnit {
  try {
    return localStorage.getItem(FLUID_UNIT_STORAGE_KEY) === 'oz' ? 'oz' : 'ml';
  } catch {
    return 'ml';
  }
}

export function setStoredFluidUnit(unit: FluidUnit): void {
  const safeUnit: FluidUnit = unit === 'oz' ? 'oz' : 'ml';
  setSafeStorageItem(FLUID_UNIT_STORAGE_KEY, safeUnit, 8);
  try {
    window.dispatchEvent(new CustomEvent('ama-fluid-unit-change', { detail: safeUnit }));
  } catch {
    // ignore event dispatch errors
  }
}

export function mlToDisplay(ml: number, unit: FluidUnit): string {
  const safeMl = Number.isFinite(ml) ? Math.max(0, ml) : 0;
  if (unit === 'oz') {
    const oz = Math.round((safeMl / ML_PER_OZ) * 10) / 10;
    return `${oz} oz`;
  }
  return `${Math.round(safeMl)} ml`;
}

export function inputToMl(value: number, unit: FluidUnit): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  return unit === 'oz' ? Math.round(value * ML_PER_OZ) : Math.round(value);
}

export function readNursingTimerState(): NursingTimerState {
  try {
    const raw = localStorage.getItem(NURSING_TIMER_STORAGE_KEY);
    if (!raw) return { leftAccum: 0, rightAccum: 0, activeSide: null, startedAtMs: null };
    const parsed = JSON.parse(raw);
    const activeSide = parsed?.activeSide === 'left' || parsed?.activeSide === 'right' ? parsed.activeSide : null;
    return {
      leftAccum: Number.isFinite(Number(parsed?.leftAccum)) ? Math.max(0, Math.floor(Number(parsed.leftAccum))) : 0,
      rightAccum: Number.isFinite(Number(parsed?.rightAccum)) ? Math.max(0, Math.floor(Number(parsed.rightAccum))) : 0,
      activeSide,
      startedAtMs: activeSide && Number.isFinite(Number(parsed?.startedAtMs)) ? Number(parsed.startedAtMs) : null,
    };
  } catch {
    return { leftAccum: 0, rightAccum: 0, activeSide: null, startedAtMs: null };
  }
}

export function writeNursingTimerState(state: NursingTimerState): void {
  try {
    if (state.leftAccum === 0 && state.rightAccum === 0 && !state.activeSide) {
      localStorage.removeItem(NURSING_TIMER_STORAGE_KEY);
    } else {
      setSafeJsonStorageItem(NURSING_TIMER_STORAGE_KEY, state, 2048);
    }
    window.dispatchEvent(new CustomEvent('ama-nursing-timer-change', { detail: state }));
  } catch {
    // ignore storage errors
  }
}

export function computeNursingDisplaySeconds(state: NursingTimerState, nowMs = Date.now()): { left: number; right: number } {
  const extra =
    state.activeSide && state.startedAtMs
      ? Math.max(0, Math.floor((nowMs - state.startedAtMs) / 1000))
      : 0;
  return {
    left: state.leftAccum + (state.activeSide === 'left' ? extra : 0),
    right: state.rightAccum + (state.activeSide === 'right' ? extra : 0),
  };
}
