import { useLayoutEffect, useRef } from "react";
import { resetPageScroll } from "./page-scroll.ts";

/** New sections start at the top; normal scrolling never changes the header. */
export function usePageScroll(currentView: string) {
  const viewRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    resetPageScroll(viewRef.current);
  }, [currentView]);
  return viewRef;
}
