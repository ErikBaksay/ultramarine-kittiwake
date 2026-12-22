"use strict";

function createDriveAudio(button) {
  const Audio = window.AudioContext || window.webkitAudioContext;
  const ratios = [1, 0.66, 0.49, 0.39, 0.33];
  const upshift = [8, 12.7, 18.5, 25];
  const downshift = [0, 6, 10.4, 15.2, 21.3];
  let audio, master, engine, exhaust, tone, tread, skid, surface;
  let enabled = false, starting = false, playing = false;
  let gear = 0, shiftEnds = 0, nextUpdate = 0;

  function init() {
    audio = new Audio();
    master = audio.createGain();
    master.gain.value = 0;
    master.connect(audio.destination);

    engine = audio.createOscillator();
    // Offset harmonics give the exhaust pulse a strong body above the idle fundamental.
    engine.setPeriodicWave(audio.createPeriodicWave(
      new Float32Array([0, 0, 0.34, 0, 0.28, 0, 0.1, 0, 0.06]),
      new Float32Array([0, 0.55, 0.81, 0.31, 0.14, 0.14, 0.11, 0.08, 0.06])
    ));
    engine.frequency.value = 32;
    tone = audio.createBiquadFilter();
    tone.type = "lowpass";
    tone.frequency.value = 230;
    tone.Q.value = 0.45;
    exhaust = audio.createGain();
    exhaust.gain.value = 0;
    engine.connect(tone).connect(exhaust).connect(master);
    engine.start();

    // Two bands share one loop. Skid adds a separate hiss over the continuous tread.
    const buffer = audio.createBuffer(1, audio.sampleRate * 2, audio.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const noise = audio.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;

    const treadBand = audio.createBiquadFilter();
    treadBand.type = "bandpass";
    treadBand.frequency.value = 310;
    treadBand.Q.value = 0.55;
    tread = audio.createGain();
    tread.gain.value = 0;
    noise.connect(treadBand).connect(tread).connect(master);

    surface = audio.createBiquadFilter();
    surface.type = "bandpass";
    surface.Q.value = 0.62;
    skid = audio.createGain();
    skid.gain.value = 0;
    noise.connect(surface).connect(skid).connect(master);
    noise.start();
  }

  if (!Audio) {
    button.hidden = true;
    return {update() {}};
  }

  button.onclick = async () => {
    if (starting) return;
    if (enabled) {
      enabled = playing = false;
      button.setAttribute("aria-pressed", "false");
      master.gain.setTargetAtTime(0, audio.currentTime, 0.025);
      setTimeout(() => {
        if (!enabled && !starting) audio.suspend().catch(() => {});
      }, 180);
      return;
    }

    starting = true;
    try {
      if (!audio) init();
      if (audio.state !== "running") await audio.resume();
      enabled = true;
      button.setAttribute("aria-pressed", "true");
    } catch {
      button.disabled = true;
    } finally {
      starting = false;
    }
  };

  function update(car, throttle, paused) {
    if (!enabled) return;
    const now = audio.currentTime;
    if (playing === paused) {
      playing = !paused;
      master.gain.setTargetAtTime(playing ? 0.30 : 0, now, 0.035);
      nextUpdate = now;
    }
    if (paused || now < nextUpdate) return;
    nextUpdate = now + 1 / 35;

    const speed = Math.hypot(car.vx, car.vy);
    const snow = car.snow ?? (car.shoulder ? 1 : 0);
    const previousGear = gear;
    while (speed > upshift[gear]) gear++;
    while (speed < downshift[gear]) gear--;
    if (gear > previousGear) shiftEnds = now + 0.19;

    const load = throttle * (1 - 0.82 * Math.max(0, (shiftEnds - now) / 0.19));
    const firingRate = 32 + speed * ratios[gear] * 10 + load * 8;
    engine.frequency.setTargetAtTime(firingRate, now, 0.065);
    tone.frequency.setTargetAtTime(170 + firingRate * (1.3 + load * 4.4), now, 0.075);
    exhaust.gain.setTargetAtTime(0.13 + load * 0.29 + Math.min(speed, 34) * 0.002, now, 0.085);

    const motion = Math.min(1, speed / 13);
    tread.gain.setTargetAtTime(motion * (0.045 + snow * 0.22), now, 0.09);
    surface.frequency.setTargetAtTime(650 + speed * 15 + (car.sliding ? 560 : 0) - snow * 230, now, 0.07);
    skid.gain.setTargetAtTime(motion * (0.035 + snow * 0.065 + (car.sliding ? 0.24 : 0)), now, 0.06);
  }

  return {update};
}
