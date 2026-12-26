export const buttonClass =
  "inline-flex items-center justify-center rounded-md border border-zinc-300 px-4 py-2 text-sm font-medium hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:hover:bg-zinc-900";

export const fieldClass = "w-full rounded-md border border-zinc-300 bg-transparent p-2 text-sm dark:border-zinc-700";

// The redesigned buttons, using the colours in globals.css. Pages move over to these one at a time.
// A button needs one look and one size, for example `${primaryButton} ${largeButton}`.
const button = "inline-flex cursor-pointer items-center justify-center gap-2 border font-medium whitespace-nowrap";

export const primaryButton = `${button} border-primary bg-primary text-on-primary hover:opacity-85`;
export const outlineButton = `${button} border-edge bg-background text-foreground hover:bg-hover`;

export const regularButton = "h-11 rounded-lg px-4 text-[15px] md:h-10";
export const largeButton = "h-13 rounded-[10px] px-6 text-[17px]";
