"use strict";

// One thumb anywhere on the picture. Hold to drive, let go to stop, drag towards a side road to take it.
const touchDrive = (() => {
  const surface = document.querySelector("#view"), stick = document.querySelector("#stick");
  const rest = 16, full = 46;  // Pixels before a drag counts, and the longest pull shown.
  let pointer = null, originX = 0, originY = 0, wish = null, aimed = -Infinity, back = false, used = false;

  surface.addEventListener("pointerdown", event => {
    if (event.button !== 0 || pointer !== null || document.body.matches(".titled,.mapping,.photo,.paneled,.paused")) return;
    pointer = event.pointerId;
    used = true;
    surface.setPointerCapture(pointer);
    originX = event.clientX;
    originY = event.clientY;
    wish = null;
    show(0,0);
    stick.classList.add("down");
  });

  function show(x,y) {
    stick.style.transform = `translate(${originX}px,${originY}px)`;
    stick.firstElementChild.style.transform = `translate(${x}px,${y}px)`;
  }

  surface.addEventListener("pointermove", event => {
    if (event.pointerId !== pointer) return;
    let x = event.clientX-originX, y = event.clientY-originY;
    const pull = Math.hypot(x,y);
    if (pull>full) {
      // The ring trails behind the thumb, so a new direction is always one short drag away.
      originX += x*(1-full/pull);
      originY += y*(1-full/pull);
      x *= full/pull;
      y *= full/pull;
    }
    show(x,y);
    if (pull<rest) { wish = null; return; }
    const angle = Math.atan2(x,-y);
    if (wish===null || Math.cos(angle-wish)<0.9) {
      wish = angle;
      aimed = performance.now();
    }
    // Only a long, deliberate pull asks for a turn round.
    back = pull>=full-1 && performance.now()-aimed<700;
  });

  function clear() {
    if (pointer !== null && surface.hasPointerCapture(pointer)) surface.releasePointerCapture(pointer);
    pointer = wish = null;
    aimed = -Infinity;
    back = false;
    stick.classList.remove("down");
  }
  for (const name of ["pointerup", "pointercancel", "lostpointercapture"]) {
    surface.addEventListener(name, event => { if (event.pointerId === pointer) clear(); });
  }
  surface.addEventListener("contextmenu", event => event.preventDefault());
  addEventListener("blur", clear);
  document.addEventListener("visibilitychange", () => { if (document.hidden) clear(); });

  return {
    get held() { return pointer !== null; },
    get wish() { return wish; },
    get fresh() { return performance.now()-aimed<4500; },
    // True once when the thumb was pulled away from where the car is heading.
    back(heading) {
      if (!back || wish===null) return false;
      back = false;
      return Math.cos(wish-heading)<-0.77;
    },
    get used() { return used; },
    set used(value) { used = value; },
    clear
  };
})();
