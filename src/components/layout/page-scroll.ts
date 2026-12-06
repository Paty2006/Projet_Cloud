/** Desktop and phones scroll the header and content together; tablets retain their current layout. */
export function resetPageScroll(origin: Element | null = document.querySelector(".view-container")) {
  const view = origin?.closest<HTMLElement>(".view-container") ?? document.querySelector<HTMLElement>(".view-container");
  const mobile = window.matchMedia("(max-width: 640px)").matches;
  const main = view?.closest<HTMLElement>(".main-content");
  if (view) view.scrollTop = 0;
  const desktop = window.matchMedia("(min-width: 901px)").matches;
  if ((mobile || desktop) && main) main.scrollTop = 0;
}
