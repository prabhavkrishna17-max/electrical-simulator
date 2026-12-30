import data from './parameters.json';

type Name = keyof typeof data;
/** Values with their sources live in parameters.json. Never hardcode them. */
export const P = Object.fromEntries(
  Object.entries(data).map(([k, v]) => [k, v.value]),
) as Record<Name, number>;
