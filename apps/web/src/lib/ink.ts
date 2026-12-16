// Measured panel colours (EPAPER_PALETTE in @framik/shared): exact matches dither to solid ink
export const INK = { black: "#000000", white: "#ffffff", yellow: "#fff338", red: "#bf0000", blue: "#6440ff", green: "#438a1c" } as const;
export type Ink = (typeof INK)[keyof typeof INK];
