// Leaves this page for another address. It has its own file so that tests can replace it: the browser
// stand-in they run in cannot change pages.
export function goTo(url: string): void {
  window.location.assign(url);
}
