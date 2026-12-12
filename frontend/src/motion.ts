/** Pointer effects for the whole app from three delegated listeners, so no screen has to wire its own. */
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const lit = ".card,.person,.casecard,.orb,.glass,.btn";

export function startMotion() {
  let tilted: HTMLElement | null = null;
  addEventListener("pointermove", event => {
    const target = event.target as Element;
    const surface = target.closest<HTMLElement>(lit);
    if (surface) {
      const box = surface.getBoundingClientRect();
      surface.style.setProperty("--mx", event.clientX - box.left + "px");
      surface.style.setProperty("--my", event.clientY - box.top + "px");
    }
    const tilt = calm.matches || event.pointerType !== "mouse" ? null : target.closest<HTMLElement>(".tilt");
    if (tilted && tilted !== tilt) { tilted.style.transform = ""; tilted = null; }
    if (tilt) {
      const box = tilt.getBoundingClientRect();
      const x = (event.clientX - box.left) / box.width - .5, y = (event.clientY - box.top) / box.height - .5;
      tilt.style.transform = "perspective(900px) rotateX(" + (-y * 6).toFixed(2) + "deg) rotateY(" + (x * 6).toFixed(2) + "deg) translateY(-4px)";
      tilted = tilt;
    }
  }, { passive: true });
  addEventListener("pointerdown", event => {
    const button = (event.target as Element).closest<HTMLElement>(".btn");
    if (!button || calm.matches) return;
    const box = button.getBoundingClientRect();
    const ripple = document.createElement("span");
    ripple.className = "ripple";
    ripple.style.left = event.clientX - box.left + "px";
    ripple.style.top = event.clientY - box.top + "px";
    button.append(ripple);
    ripple.addEventListener("animationend", () => ripple.remove());
  });
}

/** Cross-fades (or, from a point, sweeps) between two states of the page where the browser can. */
export function transition(update: () => void, from?: { x: number; y: number }) {
  const page = document as Document & { startViewTransition?: (run: () => void) => { ready: Promise<void> } };
  if (!page.startViewTransition || calm.matches) return update();
  document.documentElement.style.setProperty("--vx", (from?.x ?? innerWidth / 2) + "px");
  document.documentElement.style.setProperty("--vy", (from?.y ?? 0) + "px");
  document.documentElement.classList.toggle("sweep", Boolean(from));
  // A second change before this one paints skips it; that is fine.
  void page.startViewTransition(update).ready.catch(() => undefined);
}
