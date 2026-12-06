import { Children, cloneElement, isValidElement, useLayoutEffect, useRef, type HTMLAttributes, type ReactElement } from "react";

/** Measured sliding indicator, adapted from transitions-dev / 16-tabs-sliding. */
export function SlidingSegments({ children, className = "", ...props }: HTMLAttributes<HTMLDivElement>) {
  const root = useRef<HTMLDivElement>(null);
  const initialized = useRef(false);
  const keyboard = useRef(false);
  const measure = useRef<(animate: boolean) => void>(() => {});
  useLayoutEffect(() => {
    const bar = root.current;
    const pill = bar?.querySelector<HTMLElement>(".t-tabs-pill");
    if (!bar || !pill) return;
    const move = (animate: boolean) => {
      const selected = bar.querySelector<HTMLElement>('button[aria-pressed="true"]');
      if (!selected || !selected.offsetWidth) return;
      const previous = pill.style.transition;
      if (!animate) pill.style.transition = "none";
      pill.style.transform = `translateX(${selected.offsetLeft}px)`;
      pill.style.width = `${selected.offsetWidth}px`;
      pill.style.top = `${selected.offsetTop}px`;
      pill.style.height = `${selected.offsetHeight}px`;
      if (!animate) { void pill.offsetWidth; pill.style.transition = previous; }
      initialized.current = true;
    };
    move(initialized.current && !keyboard.current);
    measure.current = move;
  });
  useLayoutEffect(() => {
    const bar = root.current;
    if (!bar) return;
    const observer = new window.ResizeObserver(() => measure.current(false));
    observer.observe(bar);
    return () => observer.disconnect();
  }, []);
  return <div {...props} ref={root} className={`t-tabs ${className}`} onKeyDownCapture={() => { keyboard.current = true; }} onPointerDownCapture={() => { keyboard.current = false; }}>
    <span className="t-tabs-pill" aria-hidden="true" />
    {Children.map(children, child => isValidElement(child) && child.type === "button"
      ? cloneElement(child as ReactElement<HTMLAttributes<HTMLButtonElement>>, { className: `t-tab ${(child.props as HTMLAttributes<HTMLButtonElement>).className || ""}` }) : child)}
  </div>;
}
