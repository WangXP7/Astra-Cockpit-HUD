/* YiQi · orchestral transport, environmental bed and interactive instrument cues.
   Works under GitHub Pages subpaths and directly from a local folder. */
(() => {
  'use strict';
  if (window.YiQiAudio) return;
  const base = new URL('../assets/audio/', document.currentScript.src);
  const songs = ['intercept', 'eclipse', 'lance'];
  const knownScenes = new Set(['hangar', 'flight', 'boss', 'victory', 'defeat']);
  const settings = { music: .42, fx: .62, mute: false };
  let ctx, out, score, effects, combat, ambiance, attenuator, meter, musicMeter, fxMeter, noise, plasma;
  let unlocked = false, paused = false, hidden = document.hidden;
  let sceneName = 'hangar', sector = 0, track = 'beacon', serial = 0;
  let source, standby, local, mediaPair, lastError = '', inFlight = '', cache;
  let fileMode = base.protocol === 'file:', position = 0, loopCount = 0;
  let checkTimer, fileFade, suspendTimer, settleTimer, outgoing, releaseTimer, duckTimer;
  const cues = new Map(), playing = new Set();
  const bookmarks = new Map(), sectorThemes = new Map();
  const flightTheme = index => sectorThemes.get(index) || songs[index % songs.length];
  const nextTheme = name => songs[(songs.indexOf(name) + 1) % songs.length];
  let barrel = 0, warningUntil = 0;
  const clamp = (n,min=0,max=1) => Math.min(max, Math.max(min,n));
  const stopped = () => paused || hidden;
  const wantsMusic = () => unlocked && !stopped() && !settings.mute && settings.music > 0;
  const gainForTrack = () => settings.music * (sceneName === 'defeat' ? .52 : sceneName === 'victory' ? .79 : .94);
  const duckGain = () => 1 - .46 * Math.min(1,settings.fx / .62);
  const mediaGain = () => wantsMusic() ? gainForTrack() * (duckTimer ? duckGain() : 1) : 0;
  const url = name => new URL(name + '.mp3', base).href;
  const describe = e => String(e?.message || e || 'Audio unavailable').slice(0,140);

  function fade(param, value, duration = .055) {
    const now = ctx.currentTime;
    if (param.cancelAndHoldAtTime) param.cancelAndHoldAtTime(now);
    else {
      const current = param.value;
      param.cancelScheduledValues(now);
      param.setValueAtTime(current,now);
    }
    param.linearRampToValueAtTime(value,now + duration);
  }
  function bus(destination, volume = 1) {
    const node = ctx.createGain();
    node.gain.value = volume;
    node.connect(destination);
    return node;
  }
  function analyser(destination) {
    const node = ctx.createAnalyser();
    node.fftSize = 2048;
    node.connect(destination);
    return node;
  }
  function init() {
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) { fileMode = true; return; }
    ctx = new AudioCtor({ latencyHint: 'interactive' });
    meter = analyser(ctx.destination);
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -9;
    limiter.knee.value = 6;
    limiter.ratio.value = 14;
    limiter.attack.value = .003;
    limiter.release.value = .16;
    limiter.connect(meter);
    out = bus(limiter,0);
    musicMeter = analyser(out);
    fxMeter = analyser(out);
    attenuator = bus(musicMeter);
    score = bus(attenuator,0);
    effects = bus(fxMeter,0);
    combat = bus(effects);
    ambiance = bus(effects,0);
    // A bright but band-limited rail resonator, shared by both barrels.
    plasma = ctx.createPeriodicWave(new Float32Array(9),Float32Array.of(0,1,.43,.14,.062,.15,.05,.033,.012));
    // A quiet reactor pulse derived from two detuned motors and filtered air.
    noise = ctx.createBuffer(1,ctx.sampleRate * 2,ctx.sampleRate);
    const wave = noise.getChannelData(0);
    let seed = 11117;
    for (let i = 0; i < wave.length; i++) {
      seed = Math.imul(16807,seed) >>> 0;
      wave[i] = (seed / 2147483648 - 1);
    }
    for (const [hz,amount] of [[57,.012],[58.07,.008],[115.6,.003]]) {
      const rotor = ctx.createOscillator();
      rotor.frequency.value = hz;
      rotor.connect(bus(ambiance,amount));
      rotor.start();
    }
    const airflow = ctx.createBufferSource(), filter = ctx.createBiquadFilter();
    airflow.buffer = noise; airflow.loop = true;
    filter.type = 'lowpass'; filter.frequency.value = 430;
    airflow.connect(filter).connect(bus(ambiance,.027));
    airflow.start();
  }
  // During a scene change a single outgoing fade is allowed to finish.
  function stopNode(node, seconds) {
    if (!node) return;
    fade(node.level.gain,0,seconds);
    try { node.player.stop(ctx.currentTime + seconds + .014); } catch {}
  }
  function positionOf(node) {
    return node ? Math.max(0,ctx.currentTime - node.start + node.offset) : 0;
  }
  // Keep only the current element and one fading tail, even on repeated restarts.
  function discard(element) {
    element.onerror = element.ontimeupdate = null;
    element.pause();
    element.removeAttribute('src');
    element.load();
  }
  // Strict autoplay policies grant permission per <audio> element. Prime
  // both decks in the actual gesture so an automatic victory, boss entry or
  // loop can still change tracks after temporary user activation expires.
  function primeLocalPair() {
    mediaPair = [new Audio(), new Audio()];
    for (const element of mediaPair) {
      element.volume = 0;
      element.src = url('beacon');
      element.play().then(() => {
        if (element !== local && element !== outgoing) discard(element);
      }).catch(() => {}); // Replacing the priming source may abort this play.
    }
  }
  function finishTail() {
    clearInterval(releaseTimer);
    if (outgoing) discard(outgoing);
    outgoing = null;
  }
  function releaseLocal() {
    clearInterval(fileFade);
    finishTail();
    const element = outgoing = local;
    local = null;
    const start = performance.now(), initial = element.volume;
    if (element.paused || initial === 0) { finishTail(); return; }
    let fadeAt;
    releaseTimer = setInterval(() => {
      const now = performance.now();
      // Hold the previous file briefly on slower drives until playback begins.
      if (!fadeAt && (local?.readyState >= 3 || now-start > 900)) fadeAt = now;
      const progress = fadeAt ? clamp((now - fadeAt) / 350) : 0;
      element.volume = Math.min(initial,mediaGain()) * (1-progress);
      if (progress >= 1 || !wantsMusic()) finishTail();
    },20);
  }
  function stopMusic(retain) {
    ++serial;
    inFlight = '';
    clearTimeout(checkTimer); checkTimer = 0;
    clearTimeout(settleTimer); settleTimer = 0;
    finishTail();
    if (local) {
      clearInterval(fileFade);
      if (retain && local.dataset.track === track) position = local.currentTime || 0;
      local.volume = 0;
      local.pause();
      if (!retain) { discard(local); local = null; }
    }
    stopNode(standby,.025); standby = null;
    if (source) {
      if (retain && source.name === track) position = positionOf(source) % source.player.buffer.duration;
      stopNode(source,.035); source = null;
    }
    if (!retain) position = 0;
  }
  function localVolume(duration = .09) {
    clearInterval(fileFade);
    if (!local) return;
    const player = local, start = performance.now(), initial = player.volume;
    const final = mediaGain();
    const tick = () => {
      const f = clamp((performance.now() - start) / (duration * 1000));
      player.volume = clamp(initial + (final-initial)*f);
      if (f >= 1) clearInterval(fileFade);
    };
    fileFade = setInterval(tick,24);
    tick();
  }
  function stream() {
    if (!wantsMusic()) return;
    if (!local || local.dataset.track !== track) {
      if (local) releaseLocal();
      local = mediaPair?.find(player => player !== outgoing) || new Audio();
      const element = local, name = track;
      element.dataset.track = name;
      element.loop = true;
      element.volume = 0;
      let latest = position;
      element.ontimeupdate = () => {
        if (local !== element) return;
        const wrapped = element.currentTime + 2 < latest;
        latest = element.currentTime;
        if (sceneName === 'flight' && name === track && wantsMusic() &&
            (wrapped || element.duration - element.currentTime < .67) && !element.seeking) {
          bookmarks.delete(name);
          track = nextTheme(name);
          loopCount++;
          position = 0;
          stream();
        } else if (wrapped) loopCount++;
      };
      element.onerror = () => {
        if (local === element) lastError = 'Cannot read ' + name + '.mp3';
      };
      element.src = url(track);
      if (position) element.currentTime = position;
    }
    if (local.paused) {
      const element = local;
      element.play().then(() => {
        if (element !== local || !wantsMusic()) return;
        lastError = ''; localVolume(.33);
      }).catch(e => {
        if (element === local && e.name !== 'AbortError') lastError = describe(e);
      });
    } else localVolume();
  }
  function startBuffer(buffer,name) {
    const now = ctx.currentTime, player = ctx.createBufferSource(), level = bus(score,0);
    player.buffer = buffer;
    player.loop = true;
    player.connect(level);
    const offset = position % buffer.duration;
    player.start(now,offset);
    const current = { player, level, start:now, offset, name };
    player.onended = () => {
      player.disconnect(); level.disconnect();
      if (standby === current) standby = null;
    };
    stopNode(standby,.018);
    standby = source;
    stopNode(standby,.62);
    source = current;
    fade(level.gain,1,standby ? .65 : .14);
    position = 0;
    lastError = '';
    // Use another theme on a long flight. The native loop stays audible on a slow connection.
    clearTimeout(checkTimer); checkTimer = 0;
    scheduleNext();
  }
  function scheduleNext() {
    if (sceneName !== 'flight' || !source || checkTimer || !wantsMusic()) return;
    const current = source, duration = current.player.buffer.duration;
    checkTimer = setTimeout(() => {
      checkTimer = 0;
      if (source !== current || sceneName !== 'flight' || !wantsMusic()) return;
      bookmarks.delete(current.name);
      track = nextTheme(current.name);
      position = 0;
      loopCount++;
      transport();
    }, Math.max(240,(duration - positionOf(current) % duration - .8)*1000));
  }
  // Keep the short menu-to-flight gap useful even on a cold connection.
  // Cache only the two most recently requested compressed tracks, never playing
  // them without an explicit gesture. Clones are needed because decoding detaches buffers.
  const bytesByName=new Map();
  function musicBytes(name){
    if(bytesByName.has(name))return bytesByName.get(name);
    const work=fetch(url(name)).then(response=>{
      if(!response.ok)throw new Error(name+' HTTP '+response.status);
      return response.arrayBuffer()
    });
    bytesByName.set(name,work);
    work.catch(()=>{if(bytesByName.get(name)===work)bytesByName.delete(name)});
    while(bytesByName.size>2)bytesByName.delete(bytesByName.keys().next().value);
    return work
  }
  function prime(index){
    if(fileMode||!wantsMusic()||navigator.connection?.saveData)return;
    const name=flightTheme(index);
    if(name&&name!==source?.name&&name!==cache?.name)musicBytes(name).catch(()=>{});
  }
  async function transport() {
    if (!wantsMusic()) return;
    if (fileMode) { stream(); return; }
    if (source?.name === track) { scheduleNext(); return; }
    if (inFlight === track) return;
    const id = ++serial, name = track;
    inFlight = name;
    try {
      let buffer;
      if (cache?.name === name) buffer = cache.buffer;
      else {
        const bytes = await musicBytes(name);
        if (id !== serial) return;
        buffer = await ctx.decodeAudioData(bytes.slice(0));
        if (id !== serial) return;
        cache = {name,buffer};
      }
      if (id === serial && wantsMusic() && track === name) startBuffer(buffer,name);
    } catch (e) {
      if (id !== serial) return;
      lastError = describe(e);
      stopNode(source,.08); source = null;
      fileMode = true;
      stream();
    } finally {
      if (id === serial) inFlight = '';
    }
  }
  function stopEffects() {
    for (const item of playing) {
      try { item.stop(ctx.currentTime + .025); } catch {}
    }
    playing.clear();
    cues.clear();
    warningUntil = 0;
    clearTimeout(duckTimer); duckTimer = 0;
    fade(combat.gain,1,.055);
    fade(attenuator.gain,1,.055);
  }
  function update() {
    if (!unlocked) return;
    const silent = stopped() || settings.mute;
    if (ctx) {
      clearTimeout(suspendTimer);
      if (!silent && ctx.state !== 'running') ctx.resume().catch(e => { lastError = describe(e); });
      fade(out.gain,silent ? 0 : .93,.036);
      fade(score.gain,gainForTrack(),.08);
      const quiet = silent || !settings.fx;
      fade(effects.gain,quiet ? 0 : settings.fx,quiet ? .02 : .055);
      if (quiet) stopEffects();
      fade(ambiance.gain,sceneName === 'hangar' ? .65 : sceneName === 'flight' || sceneName === 'boss' ? 1 : .24,.48);
      if (silent) {
        // Let the output ramp down before suspending, so returning to a hidden
        // tab does not release a queue of stale combat or menu sounds.
        suspendTimer = setTimeout(() => {
          if (stopped() || settings.mute) ctx.suspend().catch(() => {});
        },100);
      }
    }
    if (!wantsMusic()) {
      clearTimeout(settleTimer); settleTimer = 0;
      if (source || inFlight || outgoing || (local && !local.paused)) stopMusic(true);
    } else if (fileMode ? (local && !local.paused && local.dataset.track !== track)
                        : (source?.name !== track && inFlight !== track)) {
      // Merge rapid restarts and overlapping phase updates before fetching a cue.
      if (!settleTimer) settleTimer = setTimeout(() => {
        settleTimer = 0; transport();
      },80);
    } else transport();
  }
  function unlock() {
    if (!unlocked) {
      try { init(); } catch (e) { ctx = null; fileMode = true; lastError = describe(e); }
      if (fileMode) primeLocalPair();
      unlocked = true;
    } else if (ctx?.state === 'running' && !local?.paused && (source || local || inFlight)) return;
    update();
  }
  function set(next = {}) {
    for (const key of ['music','fx']) {
      if (Number.isFinite(next[key])) settings[key] = clamp(next[key]);
    }
    if (typeof next.mute === 'boolean') settings.mute = next.mute;
    update();
  }
  function scene(next,index = sector) {
    if (!knownScenes.has(next)) return;
    const nextSector = clamp(Math.trunc(Number(index)) || 0,0,11);
    if (next === sceneName && nextSector === sector) return;
    // Keep the actual playhead across menu visits, including paused games.
    // The next sortie after a result uses the following theme; ordinary
    // upgrades, stage transitions and short pauses never change the score.
    const result = next === 'victory' || next === 'defeat';
    if (sceneName === 'flight') sectorThemes.set(sector,track);
    if (result && (sceneName === 'flight' || sceneName === 'boss')) {
      sectorThemes.set(sector,nextTheme(flightTheme(sector)));
    }
    sceneName = next; sector = nextSector;
    const target = next === 'flight' ? flightTheme(sector) : next === 'boss' ? 'leviathan' : 'beacon';
    if (target !== track) {
      let playhead = position;
      if (source?.name === track) playhead = positionOf(source) % source.player.buffer.duration;
      else if (local?.dataset.track === track) playhead = local.currentTime;
      if (playhead > 0) bookmarks.set(track,playhead);
      ++serial; inFlight = '';
      clearTimeout(checkTimer); checkTimer = 0;
      clearTimeout(settleTimer); settleTimer = 0;
      track = target;
      // Beacon's lead-in precedes each downbeat by 242 ms. Start on a bar
      // boundary so the result sting lands over the new phrase's pickup.
      const bar = 240 / 84;
      position = next === 'victory' ? 12 * bar : next === 'defeat' ? 21 * bar : bookmarks.get(track) || 0;
      loopCount = 0;
    }
    update();
  }
  function pause(value) {
    if (Boolean(value) === paused) return;
    paused = Boolean(value);
    update();
  }
  document.addEventListener('visibilitychange', () => {
    hidden = document.hidden; update();
  });
  window.addEventListener('pagehide', () => { hidden = true; update(); });
  window.addEventListener('pageshow', () => { hidden = document.hidden; update(); });

  // Per-cue cooldowns in seconds. A dense barrage cannot drown out warnings.
  const throttle = {shot:.064,lanceShot:.11,missileShot:.14,hit:.053,hurt:.17,shieldHit:.17,shieldBreak:.5,boom:.115,elite:.95,shield:.18,scan:.23,
    dash:.14,pulse:.12,chain:.12,drone:.27,level:.31,warn:.43,jump:.48,click:.045,
    heal:.21,pickup:.062,lock:.12,win:.8,lose:.8};
  const urgent = new Set(['hurt','shieldBreak','warn','elite','level','win','lose','jump']);
  const weapon = new Set(['shot','missileShot','lanceShot','pulse','dash']);
  function sfx(name,pan = 0) {
    if (!ctx || stopped() || settings.mute || !settings.fx || !Object.hasOwn(throttle,name)) return false;
    const now = ctx.currentTime, important = urgent.has(name), gap = now - (cues.get(name) ?? -10);
    const limit = name === 'warn' ? Infinity : important ? 54 : weapon.has(name) ? 40 : 30;
    if (gap < throttle[name] || playing.size > limit) return false;
    cues.set(name,now);
    const balance = clamp(Number(pan) || 0,-1,1)*.72;
    const jitter = 1 + (Math.random()-.5)*.16;
    if (important) {
      // Both warning pulses must clear the weapons, even if another cue
      // (e.g. shield break) arrives between them.
      if (name === 'warn') warningUntil = now + .29;
      const release = Math.max(warningUntil,now + .16);
      fade(combat.gain,warningUntil > now ? .32 : .56,.013);
      combat.gain.setTargetAtTime(1,release,.115);
      fade(attenuator.gain,duckGain(),.03);
      attenuator.gain.setTargetAtTime(1,release,.17);
      if (fileMode && local && wantsMusic()) {
        clearTimeout(duckTimer);
        duckTimer = setTimeout(() => {
          duckTimer = 0;
          if (wantsMusic()) localVolume(.38);
        },(release-now)*1000);
        localVolume(.045);
      }
    }
    function emit(type,hz,end,duration,vol,delay=0,attack=.005,stereo=balance,travel=0,hold=0) {
      const start = now + delay, finish = start + duration;
      const gain = ctx.createGain(), isNoise = type === 'air' || type === 'rumble';
      const voice = isNoise ? ctx.createBufferSource() : ctx.createOscillator();
      let filter, panner;
      if (isNoise) {
        voice.buffer = noise;
        filter = ctx.createBiquadFilter();
        filter.type = type === 'air' ? 'bandpass' : 'lowpass';
        filter.Q.value = type === 'air' ? .68 : 1.15;
        filter.frequency.setValueAtTime(hz,start);
        filter.frequency.exponentialRampToValueAtTime(end,finish);
        voice.connect(filter).connect(gain);
      } else {
        if (type === 'plasma') voice.setPeriodicWave(plasma);
        else voice.type = type;
        voice.frequency.setValueAtTime(hz,start);
        voice.frequency.exponentialRampToValueAtTime(end,finish);
        voice.connect(gain);
      }
      // Direct mono upmix duplicates the signal. Match the equal-power
      // panner at centre so crossing the reticle doesn't add 3 dB.
      const spatial = (stereo || travel) && ctx.createStereoPanner;
      if (!spatial) vol *= Math.SQRT1_2;
      gain.gain.setValueAtTime(0,start);
      gain.gain.linearRampToValueAtTime(vol,start + attack);
      if (hold) gain.gain.linearRampToValueAtTime(vol*.64,start + attack + hold);
      gain.gain.exponentialRampToValueAtTime(.0001,finish);
      const destination = important ? effects : combat;
      if (spatial) {
        panner = ctx.createStereoPanner();
        panner.pan.setValueAtTime(clamp(stereo,-1,1),start);
        if (travel) panner.pan.linearRampToValueAtTime(clamp(stereo+travel,-1,1),start+duration*.55);
        gain.connect(panner).connect(destination);
      } else gain.connect(destination);
      playing.add(voice);
      voice.onended = () => {
        playing.delete(voice);
        voice.disconnect(); gain.disconnect(); filter?.disconnect(); panner?.disconnect();
      };
      // The noise bed is longer than every effect. Vary the grain on each hit.
      if (isNoise) voice.start(start,Math.random()*(noise.duration-duration-.02));
      else voice.start(start);
      voice.stop(finish + .01);
    }
    const tone = (...args) => emit('sine',...args);
    const air = (...args) => emit('air',...args);
    const bass = (...args) => emit('rumble',...args);
    switch (name) {
      case 'shot': {
        // Alternating coils, initial capacitor crack and a lighter sustained burst.
        const side=++barrel%2 ? -1 : 1, muzzle=balance*.78+side*.22;
        const accent=gap>.36 ? 1.22 : barrel%4===0 ? 1.06 : .91;
        emit('plasma',(side<0?950:1140)*jitter,117,.122,.103*accent,0,.0015,muzzle,-side*.19,.012);
        tone(184*jitter,54,.165,.143*accent,0,.003,muzzle,0,.009);
        air(6300*jitter,530,.078,.15,.001,.001,muzzle);
        if (accent>1) air(1130,3700*jitter,.095,.072,.04,.012,muzzle,-side*.36);
        break;
      }
      case 'lanceShot': {
        // A short magnetic snap into a sustained two-sided shearing beam.
        tone(219*jitter,42,.43,.185,0,.004);
        air(7300,630,.145,.23,0,.002);
        emit('plasma',510*jitter,119,.32,.092,0,.009,balance,0,.041);
        for (const side of [-1,1]) {
          const edge=balance*.75+side*.2;
          tone((1460+side*36)*jitter,263+side*8,.385,.054,.012,.022,edge,side*.56,.066);
          air(1100,6100*jitter,.36,.083,.031,.07,edge,side*.48,.042);
        }
        tone(815*jitter,288,.32,.031,.176,.034,-balance*.3);
        break;
      }
      case 'missileShot': {
        // Sequential ejector clacks, then separate motors opening outwards.
        const interval=.061*jitter;
        for (const side of [-1,1]) {
          const start=side>0?interval:0, port=balance*.75+side*.16;
          emit('triangle',192*jitter,42,.194,.176,start,.002,port,0,.012);
          air(4900*jitter,920,.084,.165,start,.002,port);
          bass(1800,112,.43,.295,start+.011,.027,port,side*.56,.073);
          air(480,4800*jitter,.44,.16,start+.027,.061,port,side*.7,.103);
          tone(370+side*26,920*jitter,.34,.042,start+.037,.039,port,side*.62,.044);
        }
        break;
      }
      case 'hit':
        air(3890*jitter,740,.11,.125); emit('triangle',295*jitter,91,.103,.112);
        if (gap>.2) tone((1530+Math.random()*1700)*jitter,1160,.125,.041,.007,.001,balance,-balance*.42);
        break;
      case 'shieldHit': tone(940*jitter,428,.24,.166); tone(1304,746,.154,.063);
        air(5000,1780,.124,.079); break;
      case 'shieldBreak':
        bass(2040,119,.48,.31); emit('plasma',646,86,.41,.173,0,.003);
        air(7100,820,.32,.2,.016); tone(368,164,.3,.102,.12);
        [2650,1770,3210,1390].forEach((hz,i)=>{
          const side=i%2?1:-1;
          tone(hz*jitter,hz*.69,.21+i*.04,.043-i*.004,.03+i*.047,.001,balance*.55+side*.25,side*.46);
        });break;
      case 'hurt': bass(1800,122,.52,.385); emit('triangle',222,47,.49,.24); tone(510,415,.18,.08,.04); break;
      case 'boom': {
        const scale=gap>.35 ? 1 : .74, direction=balance>0?-1:1;
        bass(2080*jitter,53,.67*jitter,.39*scale,0,.006,balance,0,.033);
        tone(147*jitter,34,.57,.22*scale,0,.005,balance*.45);
        air(5400*jitter,273,.24,.19*scale,.005,.003);
        if (gap>.23) {
          bass(796*jitter,71,.6,.215,.107*jitter,.019,balance,direction*.53);
          air(2400*jitter,573,.21,.126,.136,.004,balance,direction*.79);
          air(3930*jitter,1300,.16,.097,.225*jitter,.003,balance*.3,-direction*.47);
        }
        break;
      }
      case 'elite': emit('triangle',127,80,.94,.24); tone(220,192,.81,.096,.16); bass(2300,120,.53,.26); break;
      case 'shield': tone(198,1090,.47,.135); tone(702,1412,.56,.061,.035); air(440,1880,.42,.098); break;
      case 'scan': tone(1320,1350,.55,.095); tone(1320,1300,.6,.043,.168); air(380,1360,.42,.076); break;
      case 'dash':
        tone(128*jitter,910,.224,.113,0,.007,balance,0,.04);
        bass(870,52,.48,.31,.048,.012,balance,0,.047);
        for (const side of [-1,1]) {
          air(410,6450,.24,.165,0,.046,side*.79,-side*.68,.054);
          air(5100,220,.43,.16,.103,.022,side*.07,side*.87,.045);
          tone(668+side*29,79,.31,.048,.094,.021,side*.15,side*.77);
        }break;
      case 'pulse': tone(670,42,.58,.24); tone(142,60,.45,.14,.08); air(3600,370,.35,.18); break;
      case 'chain': [0,.066,.133].forEach((d,i) => {air(4800,850,.135,.15,d,.002,i===1?.37:-.37);tone(1750-i*130,340,.09,.055,d);}); break;
      case 'drone': emit('triangle',140,510,.41,.095,0,.08); tone(396,850,.32,.062,.13); break;
      case 'level': tone(660,659,.64,.125); tone(990,989,.55,.078,.024); tone(1322,1320,.72,.052,.065); break;
      case 'warn': [0,.16].forEach(d => {emit('triangle',920,805,.136,.2,d,.004,balance,0,.016);tone(452,410,.141,.143,d);}); break;
      case 'jump': bass(95,3200,.92,.32,0,.36); tone(65,760,.8,.19,0,.23); tone(710,60,.97,.21,.71); air(5340,200,1.18,.24,.68); break;
      case 'click': tone(1060,770,.064,.071); air(2800,1510,.06,.061); break;
      case 'heal': tone(491,738,.32,.092); tone(978,1450,.43,.051,.055); break;
      case 'pickup': tone(920*jitter,1280,.138,.072); tone(1840*jitter,2550,.12,.022); break;
      case 'lock': tone(1200,1165,.082,.102); tone(1710,1670,.138,.091,.068); break;
      case 'win': [293.66,440,587.3,740].forEach((f,i) => tone(f,f*1.003,1.45,.125-i*.017,.026*i,.022)); air(430,3680,1.4,.14,0,.41); break;
      case 'lose': bass(1520,110,1.34,.27); emit('triangle',180,52,1.64,.185); tone(350,74,1.37,.098,.16); break;
    }
    return true;
  }
  const data = new Float32Array(2048);
  function levels(node) {
    if (!node || ctx.state !== 'running') return [0,0];
    node.getFloatTimeDomainData(data);
    let rms = 0, peak = 0;
    for (const sample of data) { rms += sample*sample; peak = Math.max(peak,Math.abs(sample)); }
    return [Math.sqrt(rms/data.length),peak];
  }
  function status() {
    const [rms,peak] = levels(meter);
    const duration = local?.duration || source?.player.buffer.duration ||
      (cache?.name === track ? cache.buffer.duration : 0);
    const seconds = local?.currentTime ?? (source ? positionOf(source) : position);
    return {
      ...settings, unlocked, paused: stopped(), scene:sceneName, sector,
      track: local?.dataset.track || source?.name || track, target:track,
      playing: wantsMusic() && (local ? !local.paused && local.readyState >= 2 : !!source && ctx?.state === 'running'),
      currentTime: duration ? seconds % duration : seconds, duration,
      loops:loopCount + (duration ? Math.floor(seconds / duration) : 0),
      engine: !unlocked ? 'locked' : fileMode ? 'media' : 'buffer', context:ctx?.state,
      rms, peak, musicRms: fileMode ? null : levels(musicMeter)[0], fxRms:levels(fxMeter)[0],
      voices:playing.size, error:lastError
    };
  }
  window.YiQiAudio = Object.freeze({ unlock, set, scene, pause, sfx, status, prime });
})();
