import { P } from './parameters';

/** Real seconds an MCB takes to trip on overload from cold. Infinity = holds. */
export function overloadSeconds(amps: number): number {
  const r2 = (amps / P.mcbRating) ** 2, pick2 = P.mcbThermalPickup ** 2;
  return r2 <= pick2 ? Infinity : P.mcbThermalTimeConstant * Math.log(r2 / (r2 - pick2));
}
export const isShortCircuit = (amps: number) => amps >= P.mcbRating * P.mcbMagneticMultiple;
export const isLeak = (live: number, neutral: number) => Math.abs(live - neutral) >= P.rccbSensitivity;

/** Temperature of a terminal that is losing `watts` in a bad joint. `dt` is in real seconds. */
export function warm(degC: number, watts: number, dt: number): number {
  const target = P.roomTemperature + watts * P.jointHeating;
  return target + (degC - target) * Math.exp(-dt / P.jointTimeConstant);
}

/** Heating of the bimetal strip. Trips at 1. `dt` is in real seconds. */
export function heat(level: number, amps: number, dt: number): number {
  const target = (amps / (P.mcbRating * P.mcbThermalPickup)) ** 2;
  return target + (level - target) * Math.exp(-dt / P.mcbThermalTimeConstant);
}
