"use strict";

const touchDrive = (() => {
  const touch = document.querySelector("#touch");
  const steering = document.querySelector("#steering");
  const gas = touch.querySelector('[data-pedal="1"]');
  const brake = touch.querySelector('[data-pedal="-1"]');
  const slideButton = touch.querySelector("[data-slide]");
  const pedalPointers = new Map();
  let steeringPointer = null;
  let turn = 0, pedal = 0, slide = false;

  function steer(value) {
    turn = value;
    steering.style.setProperty("--steer-offset", value * 32 + "%");
  }

  function updateSteering(event) {
    const {left, width} = steering.getBoundingClientRect();
    const position = ((event.clientX - left) / width - 0.5) / 0.34;
    const strength = Math.min(1, Math.max(0, (Math.abs(position) - 0.1) / 0.9));
    steer(Math.sign(position) * strength);
  }

  steering.addEventListener("pointerdown", event => {
    if (event.button !== 0 || steeringPointer !== null) return;
    event.preventDefault();
    steering.setPointerCapture(event.pointerId);
    steeringPointer = event.pointerId;
    steering.classList.add("down");
    updateSteering(event);
  });

  function updatePedals() {
    let accelerating = false, braking = false;
    slide = false;
    for (const press of pedalPointers.values()) {
      accelerating ||= press.button === gas;
      braking ||= press.button === brake;
      slide ||= press.button === slideButton || press.sliding;
    }
    pedal = braking ? -1 : Number(accelerating);
    gas.classList.toggle("down", accelerating && !braking);
    brake.classList.toggle("down", braking);
    slideButton.classList.toggle("down", slide);
  }

  for (const button of [gas, brake, slideButton]) {
    button.addEventListener("pointerdown", event => {
      if (event.button !== 0) return;
      event.preventDefault();
      button.setPointerCapture(event.pointerId);
      pedalPointers.set(event.pointerId, {button, sliding:false});
      updatePedals();
    });
  }

  touch.addEventListener("pointermove", event => {
    if (event.pointerId === steeringPointer) updateSteering(event);
    const press = pedalPointers.get(event.pointerId);
    if (press?.button !== gas) return;
    // Keep accelerating when the right thumb moves up onto the slide assist.
    const {top, left, right} = gas.getBoundingClientRect();
    const sliding = event.clientY < top - 4 && event.clientX >= left - 12 && event.clientX <= right + 12;
    if (sliding === press.sliding) return;
    press.sliding = sliding;
    updatePedals();
  });

  function endSteering() {
    steeringPointer = null;
    steering.classList.remove("down");
    steer(0);
  }

  function release(event) {
    if (event.pointerId === steeringPointer) endSteering();
    if (pedalPointers.delete(event.pointerId)) updatePedals();
  }

  for (const name of ["pointerup", "pointercancel", "lostpointercapture"]) {
    touch.addEventListener(name, release);
  }
  touch.addEventListener("contextmenu", event => event.preventDefault());

  function clear() {
    if (steeringPointer !== null) {
      if (steering.hasPointerCapture(steeringPointer)) steering.releasePointerCapture(steeringPointer);
      endSteering();
    }
    for (const [pointer, {button}] of pedalPointers) {
      if (button.hasPointerCapture(pointer)) button.releasePointerCapture(pointer);
    }
    pedalPointers.clear();
    updatePedals();
  }

  addEventListener("blur", clear);
  document.addEventListener("visibilitychange", () => { if (document.hidden) clear(); });
  matchMedia("(orientation: portrait)").addEventListener("change", clear);

  return {
    get turn() { return turn; },
    get pedal() { return pedal; },
    get slide() { return slide; },
    clear
  };
})();
