/** Whole years between two days: 29 February's birthday is on 1 March in other years. */
export const yearsOn = (born: string, on: string): number => Number(on.slice(0, 4)) - Number(born.slice(0, 4)) - (on.slice(5) < born.slice(5) ? 1 : 0);
/** Under the age from which somebody buys for themself. Nobody whose day of birth is not known is called a minor. */
export const underAge = (born: string | null, on: string, majority: number): boolean => born !== null && yearsOn(born.slice(0, 10), on) < majority;
