"use client";
// @map Freezes the page behind an open panel (job details, Ny bokning).
// Without it, a swipe on the dark backdrop, or on a panel too short to scroll, moves the page behind.

import { useEffect } from "react";

export function useScrollLock() {
  useEffect(() => {
    const html = document.documentElement;
    // Width of the page scrollbar on PC. We keep that space, so the page does not jump sideways.
    const bar = window.innerWidth - html.clientWidth;
    const before = { overflow: html.style.overflow, paddingRight: html.style.paddingRight };
    html.style.overflow = "hidden";
    if (bar > 0) html.style.paddingRight = `${bar}px`;
    // Put everything back when the panel closes.
    return () => {
      html.style.overflow = before.overflow;
      html.style.paddingRight = before.paddingRight;
    };
  }, []);
}
