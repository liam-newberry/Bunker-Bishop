/** Would the bot take a draw? `cp` is its own score in centipawns. */
export const botTakesDraw = (cp: number, ply: number) => ply >= 40 && cp <= 30
