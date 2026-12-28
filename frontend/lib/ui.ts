// Buttons and form fields, in the colours of globals.css. The CV check still has its own older look.
// A button needs one look and one size, for example `${primaryButton} ${largeButton}`.
const button =
  "inline-flex cursor-pointer items-center justify-center gap-2 border font-medium whitespace-nowrap disabled:cursor-default disabled:opacity-50";

export const primaryButton = `${button} border-primary bg-primary text-on-primary hover:opacity-85`;
export const outlineButton = `${button} border-edge bg-background text-foreground hover:bg-hover`;
export const quietButton = `${button} border-transparent text-foreground hover:bg-hover`;
export const dangerButton = `${button} border-transparent text-danger hover:bg-hover`;

export const smallButton = "h-11 rounded-lg px-3 text-[15px] sm:h-9";
export const regularButton = "h-11 rounded-lg px-4 text-[15px] md:h-10";
export const largeButton = "h-13 rounded-[10px] px-6 text-[17px]";

// The label goes around its field. On a touch screen the text is 16px, because iPhones zoom in on a field with
// smaller text.
export const fieldLabel = "block text-[15px] leading-[21px] font-medium";
export const textField =
  "mt-1.5 block w-full rounded-lg border border-edge bg-background px-[11px] py-[9px] font-normal placeholder:text-muted pointer-coarse:text-base";
