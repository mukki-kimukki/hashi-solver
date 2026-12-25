/**
 * 左、上、右、下の順に4方向の数字を格納する
 */
export const Direction = { left: 0, up: 1, right: 2, down: 3 } as const;
export const Directions = [Direction.left, Direction.up, Direction.right, Direction.down] as const;
export type Direction = (typeof Directions)[number];
export type FourWay<T> = [T, T, T, T];
export type MutableN4way = FourWay<number>;
export type N4way = Readonly<MutableN4way>;

/**
 * 各方向に線を引く本数と結果コードのタプル
 */
export type DefResult = readonly [N4way, string];

/**
 * 各方向に線を引く本数と結果コードのタプルに加え、線引き後の残り本数を返す数字手筋用の結果タプル
 */
export type NumResult = readonly [DefResult, number];

export type Address = {
  x: number;
  y: number;
};

export function isAddress(arg: unknown): arg is Address {
  return typeof arg === "object" && arg !== null && "x" in arg && "y" in arg;
}

export type AddrNumSet = [Address, number];

export const DrawType = {
  input: "input",
  solver: "solver",
} as const;
export type DrawType = (typeof DrawType)[keyof typeof DrawType];

export const DrawColorType = {
  normal: "normal",
  trial: "trial",
  highlight: "highlight",
} as const;
export type DrawColorType = (typeof DrawColorType)[keyof typeof DrawColorType];

export const InputType = {
  lines: "lines",
  number: "number",
  url: "url",
  board: "board",
} as const;
export type InputType = (typeof InputType)[keyof typeof InputType];

