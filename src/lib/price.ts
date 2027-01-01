/** "$3.29" plus a separate tenth-of-a-cent digit, the way US pump signs show it. */
export function splitPrice(mills: number): { main: string; tenth: string | null } {
  const tenth = mills % 10;
  return {
    main: `$${Math.floor(mills / 1000)}.${String(Math.floor((mills % 1000) / 10)).padStart(2, "0")}`,
    tenth: tenth === 0 ? null : String(tenth),
  };
}

/** Full precision as plain text, e.g. "$3.299" or "$3.30". */
export function formatPrice(mills: number): string {
  const { main, tenth } = splitPrice(mills);
  return main + (tenth ?? "");
}

/** Dollar amount rounded to cents, e.g. "$3.71", "−$0.42" or "$1,240.50". */
export function formatDollars(mills: number): string {
  const cents = Math.round(Math.abs(mills) / 10);
  const sign = mills < 0 && cents > 0 ? "−" : "";
  return `${sign}$${Math.floor(cents / 100).toLocaleString("en-US")}.${String(cents % 100).padStart(2, "0")}`;
}
