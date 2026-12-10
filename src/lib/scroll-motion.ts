import { initScrollSteps } from './scroll-steps';
import { initScrub } from './scrub';

/** Wired to each page; scrolling itself stays native. */
export function initScrollMotion(signal?: AbortSignal): void {
  initScrub(document, signal);
  initScrollSteps();
}
