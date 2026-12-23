"use strict";

// Every sound is synthesised, so the game ships no recordings.
function createDriveAudio() {
  const Audio = window.AudioContext || window.webkitAudioContext;
  const ratios = [1, 0.66, 0.49, 0.39, 0.33];
  const upshift = [8, 12.7, 18.5, 25];
  const downshift = [0, 6, 10.4, 15.2, 21.3];
  let audio, master, world, engine, exhaust, tone, tread, skid, surface, wind, windBand, noiseBuffer;
  let musicBus, echo, padFilter;
  let enabled = false, musical = true, playing = false, started = false;
  let gear = 0, shiftEnds = 0, nextUpdate = 0, nextBeat = 0, beat = 0;

  if (!Audio) return {update() {}, play() {}, start() {}, setSound() {}, setMusic() {}, get gear() { return 0; }};

  function gain(value,target) {
    const node = audio.createGain();
    node.gain.value = value;
    node.connect(target);
    return node;
  }
  function filter(type,frequency,q,target) {
    const node = audio.createBiquadFilter();
    node.type = type;
    node.frequency.value = frequency;
    node.Q.value = q;
    node.connect(target);
    return node;
  }

  function init() {
    audio = new Audio();
    const limiter = audio.createDynamicsCompressor();
    limiter.threshold.value = -14;
    limiter.ratio.value = 5;
    limiter.connect(audio.destination);
    master = gain(0,limiter);
    world = gain(0,master);

    engine = audio.createOscillator();
    // Offset harmonics give the exhaust pulse a strong body above the idle fundamental.
    engine.setPeriodicWave(audio.createPeriodicWave(
      new Float32Array([0, 0, 0.34, 0, 0.28, 0, 0.1, 0, 0.06]),
      new Float32Array([0, 0.55, 0.81, 0.31, 0.14, 0.14, 0.11, 0.08, 0.06])
    ));
    engine.frequency.value = 32;
    exhaust = gain(0,world);
    tone = filter("lowpass",230,0.45,exhaust);
    engine.connect(tone);
    engine.start();

    // Tread, skid and wind share one loop of noise.
    noiseBuffer = audio.createBuffer(1, audio.sampleRate * 2, audio.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const noise = audio.createBufferSource();
    noise.buffer = noiseBuffer;
    noise.loop = true;
    tread = gain(0,world);
    noise.connect(filter("bandpass",310,0.55,tread));
    skid = gain(0,world);
    surface = filter("bandpass",700,0.62,skid);
    noise.connect(surface);
    wind = gain(0,world);
    windBand = filter("bandpass",420,1.1,wind);
    noise.connect(windBand);
    noise.start();

    musicBus = gain(0.5,master);
    echo = audio.createDelay(1.5);
    echo.delayTime.value = 0.625;
    const feedback = gain(0.42,echo), wet = gain(0.5,musicBus);
    echo.connect(feedback);
    echo.connect(wet);
    padFilter = filter("lowpass",900,0.4,musicBus);
  }

  // One enveloped oscillator. Times are seconds from now unless `at` is given.
  function note(frequency,{at=audio.currentTime, attack=0.01, hold=0, release=0.4, level=0.1, type="sine", to=master, bend=0, detune=0}={}) {
    const osc = audio.createOscillator(), env = audio.createGain();
    osc.type = type;
    osc.detune.value = detune;
    osc.frequency.setValueAtTime(frequency,at);
    if (bend) osc.frequency.exponentialRampToValueAtTime(Math.max(20,frequency*bend),at+attack+hold+release);
    env.gain.setValueAtTime(0.0001,at);
    env.gain.linearRampToValueAtTime(level,at+attack);
    env.gain.setValueAtTime(level,at+attack+hold);
    env.gain.exponentialRampToValueAtTime(0.0001,at+attack+hold+release);
    osc.connect(env).connect(to);
    osc.start(at);
    osc.stop(at+attack+hold+release+0.05);
  }
  function burst({at=audio.currentTime, release=0.25, level=0.3, frequency=300, q=0.7, type="lowpass"}={}) {
    const source = audio.createBufferSource(), env = audio.createGain();
    source.buffer = noiseBuffer;
    env.gain.setValueAtTime(level,at);
    env.gain.exponentialRampToValueAtTime(0.0001,at+release);
    env.connect(master);
    source.connect(filter(type,frequency,q,env));
    source.start(at,Math.random());
    source.stop(at+release+0.05);
  }
  const midi = n => 440*2**((n-69)/12);

  const effects = {
    chime() { [76,81,88,93].forEach((n,i) => { note(midi(n),{at:audio.currentTime+i*0.085,release:1.5,level:0.085}); note(midi(n+12),{at:audio.currentTime+i*0.085,release:0.7,level:0.025}); }); },
    gate() { note(midi(81),{release:0.32,level:0.1,type:"triangle"}); note(midi(88),{at:audio.currentTime+0.07,release:0.4,level:0.08,type:"triangle"}); },
    bank() { [72,76,79,84].forEach((n,i) => note(midi(n),{at:audio.currentTime+i*0.05,release:0.5,level:0.07,type:"triangle"})); },
    finish() { [69,73,76,81,85,88].forEach((n,i) => note(midi(n),{at:audio.currentTime+i*0.1,hold:0.05,release:1.1,level:0.085,type:"triangle"})); },
    parcel() { burst({release:0.12,level:0.22,frequency:420}); [67,71,74].forEach((n,i) => note(midi(n),{at:audio.currentTime+0.1+i*0.09,release:0.7,level:0.08,type:"triangle"})); },
    lose() { note(midi(57),{release:0.45,level:0.1,type:"triangle",bend:0.6}); },
    tap() { note(midi(84),{release:0.09,level:0.035,type:"triangle"}); },
    horn() { for (const n of [64,68]) note(midi(n),{attack:0.02,hold:0.2,release:0.1,level:0.05,type:"square",to:padFilter}); },
    near() { burst({release:0.5,level:0.16,frequency:900,type:"bandpass"}); note(midi(88),{release:0.3,level:0.06}); },
    hit(strength=1) { burst({release:0.3,level:Math.min(0.75,0.16+strength*0.05),frequency:210+strength*22}); note(70,{release:0.2,level:Math.min(0.4,0.08+strength*0.025),bend:0.45}); },
    gull() {
      const at = audio.currentTime;
      for (let i=0; i<3; i++) note(1250+Math.random()*200,{at:at+i*0.24,attack:0.04,release:0.17,level:0.012,type:"sawtooth",bend:0.68,to:echo});
    }
  };

  // A slow A minor loop: soft pads, a plucked figure and a round bass.
  const chords = [[57,64,67,71,72],[53,60,64,67,72],[48,60,64,67,74],[55,59,62,69,74],[57,64,67,71,76],[50,60,65,69,72],[53,57,64,67,76],[52,59,62,67,71]];
  const figure = [0,2,4,3,1,4,2,3,0,3,4,2,1,3,4,2];
  const beatLength = 0.3125;
  function playMusic(now,night) {
    if (nextBeat < now-0.5) nextBeat = now+0.1;
    while (nextBeat < now+0.35) {
      const step = beat%16, chord = chords[Math.floor(beat/16)%chords.length];
      const verse = Math.floor(beat/128)%4;
      if (step === 0) {
        for (const n of chord.slice(1)) for (const detune of [-7,6]) {
          note(midi(n-(n>70 ? 12 : 0)),{at:nextBeat,attack:1.5,hold:2.2,release:2.6,level:0.016,type:"sawtooth",detune,to:padFilter});
        }
      }
      if (step===0 || step===7 || step===10) note(midi(chord[0]-12),{at:nextBeat,attack:0.015,hold:0.12,release:step ? 0.4 : 1,level:0.13,type:"sine",to:musicBus});
      const quiet = verse===0 && step%2;
      if (!quiet && (step%2===0 || Math.random()<0.55)) {
        const n = chord[1+figure[step]%4]+(night>0.6 && step%4===2 ? 24 : 12);
        const level = 0.028+0.012*Number(step%4===0)+Math.random()*0.006;
        for (const to of [musicBus,echo]) note(midi(n),{at:nextBeat,attack:0.006,release:0.5+night*0.4,level,type:"triangle",to});
      }
      if (verse>1 && step%4===2) {
        const source = audio.createBufferSource(), env = gain(0,musicBus);
        source.buffer = noiseBuffer;
        env.gain.setValueAtTime(0.02,nextBeat);
        env.gain.exponentialRampToValueAtTime(0.0001,nextBeat+0.06);
        source.connect(filter("highpass",7000,0.5,env));
        source.start(nextBeat,Math.random());
        source.stop(nextBeat+0.1);
      }
      nextBeat += beatLength;
      beat++;
    }
  }

  function apply() {
    if (!started) return;
    const now = audio.currentTime;
    master.gain.setTargetAtTime(enabled && !document.hidden ? 0.62 : 0,now,0.05);
    musicBus.gain.setTargetAtTime(musical ? 0.62 : 0,now,0.2);
  }
  document.addEventListener("visibilitychange",apply);

  // Browsers only allow sound after a key press or tap.
  function start() {
    if (!started) {
      try { init(); } catch { return; }
      started = true;
    }
    if (audio.state !== "running") audio.resume().catch(() => {});
    apply();
  }

  function update(car, throttle, paused, mood) {
    const speed = Math.hypot(car.vx, car.vy);
    const previousGear = gear;
    while (speed > upshift[gear]) gear++;
    while (speed < downshift[gear]) gear--;
    if (!started || !enabled || document.hidden || audio.state !== "running") return;
    const now = audio.currentTime;
    if (gear > previousGear) shiftEnds = now + 0.19;
    if (musical) playMusic(now,mood.lights);
    if (playing === paused) {
      playing = !paused;
      world.gain.setTargetAtTime(playing ? 0.52 : 0, now, 0.12);
      nextUpdate = now;
    }
    if (paused || now < nextUpdate) return;
    nextUpdate = now + 1 / 35;

    const snow = car.snow ?? (car.shoulder ? 1 : 0);
    const load = throttle * (1 - 0.82 * Math.max(0, (shiftEnds - now) / 0.19));
    // Electric cars hum smoothly instead of working through the gears.
    const electric = car.model?.electric;
    const firingRate = electric ? 64 + speed * 8 + throttle * 10 : 32 + speed * ratios[gear] * 10 + load * 8;
    engine.frequency.setTargetAtTime(firingRate, now, 0.065);
    tone.frequency.setTargetAtTime(170 + firingRate * (1.3 + load * 4.4), now, 0.075);
    exhaust.gain.setTargetAtTime((0.11 + load * 0.25 + Math.min(speed, 34) * 0.002) * (electric ? 0.45 : 1), now, 0.085);

    const motion = Math.min(1, speed / 13);
    tread.gain.setTargetAtTime(motion * (0.045 + snow * 0.22), now, 0.09);
    surface.frequency.setTargetAtTime(650 + speed * 15 + (car.sliding ? 560 : 0) - snow * 230, now, 0.07);
    skid.gain.setTargetAtTime(motion * (0.035 + snow * 0.065 + (car.sliding ? 0.24 : 0)), now, 0.06);
    windBand.frequency.setTargetAtTime(340+speed*9+130*Math.sin(now*0.4),now,0.3);
    wind.gain.setTargetAtTime(0.03+0.05*mood.snowfall+speed*0.0016+0.015*Math.sin(now*0.7),now,0.4);
  }

  return {
    start, update,
    play(name,strength) { if (started && enabled && audio.state === "running") effects[name](strength); },
    setSound(value) { enabled = value; apply(); },
    setMusic(value) { musical = value; apply(); },
    get gear() { return gear; }
  };
}
