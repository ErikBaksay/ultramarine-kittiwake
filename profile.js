"use strict";

// Progress and preferences live in this browser. Everything still works if storage is blocked.
const profile = (() => {
  const key = "nordvik.profile.v1";
  const state = {
    kroner:0, deliveries:0, streak:0, bestDrift:0,
    lanterns:[], medals:{},
    car:"coupe", cars:["coupe"], paint:"ember", paints:["ember"], extra:"none", extras:["none"],
    sound:true, music:true, time:"auto", help:true, picture:"auto", ready:false, tips:[]
  };
  try {
    const saved = JSON.parse(localStorage.getItem(key)) ?? {};
    for (const [name,value] of Object.entries(state)) {
      if (typeof saved[name] === typeof value && Array.isArray(saved[name]) === Array.isArray(value)) state[name] = saved[name];
    }
  } catch {}
  let pending = 0;
  function write() {
    clearTimeout(pending);
    pending = 0;
    try { localStorage.setItem(key,JSON.stringify(state)); } catch {}
  }
  // Phones may close a hidden page without another event.
  addEventListener("pagehide", write);
  globalThis.document?.addEventListener("visibilitychange", () => { if (document.hidden && pending) write(); });
  return {
    state,
    save() { pending ||= setTimeout(write,400); },
    earn(amount) {
      state.kroner += Math.round(amount);
      this.save();
      return Math.round(amount);
    }
  };
})();
