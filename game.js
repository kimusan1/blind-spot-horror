'use strict';
const $ = id => document.getElementById(id);
const rooms = ['접수실', '비상계단', '입원실', '4층 복도'];
const positions = ['left top','right top','left bottom','right bottom'];
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const duration = 135;
const pad = n => String(n).padStart(2,'0');
const random = (a,b) => a + Math.random()*(b-a);
const pick = items => items[Math.floor(Math.random()*items.length)];
let mode = 'menu', run, last = performance.now(), menuTime = 0, holding = false;

function setMode(next) {
  mode = document.body.dataset.mode = next;
  const menu = mode === 'menu';
  const live = mode === 'play' || mode === 'paused';
  $('menu').hidden = $('foot').hidden = $('hall').hidden = !menu;
  $('pauseGame').hidden = $('game').hidden = !live;
  $('monitor').hidden = !live || !!run?.door;
  $('entry').hidden = !live || !run?.door;
  $('intrusion').hidden = !live || !run?.intrusion;
  $('shock').hidden = mode !== 'death';
  if (!live) $('danger').style.opacity = 0;
  last = performance.now();
}
function icon(id, symbol, label) {
  $(id).querySelector('use').setAttribute('href','#'+symbol);
  $(id).setAttribute('aria-label',label);
  $(id).title = label;
}

// Decode the five recorded clips once. Only a user gesture starts playback.
let context, bus, muted = false;
const buffers = {}, sources = {};
const levels = {room:.75, knock:.76, scare:.55, breath:.85, switch:.8};
function sound(name, rate=1) {
  if (!buffers[name] || context.state === 'suspended') return;
  sources[name]?.stop();
  const source = sources[name] = context.createBufferSource();
  source.buffer = buffers[name];
  source.playbackRate.value = rate;
  source.loop = name === 'room';
  const gain = context.createGain();
  gain.gain.value = levels[name];
  source.connect(gain).connect(bus);
  source.start();
}
function unlock() {
  if (!window.AudioContext) return;
  if (!context) {
    context = new AudioContext();
    bus = context.createGain();
    bus.gain.value = muted ? 0 : 1;
    bus.connect(context.destination);
    for (const name in levels) {
      fetch('assets/'+name+'.wav').then(r=>r.arrayBuffer())
        .then(data=>context.decodeAudioData(data)).then(buffer=>{
          buffers[name]=buffer;
          if (name==='room') sound(name);
        }).catch(()=>{ $('audio').title='일부 소리를 불러올 수 없습니다'; });
    }
  }
  context.resume();
}
document.addEventListener('pointerdown', unlock, {once:true});
document.addEventListener('keydown', unlock, {once:true});
$('audio').onclick = () => {
  unlock();
  muted = !muted;
  if (bus) bus.gain.value = muted ? 0 : 1;
  icon('audio',muted?'muted':'sound',muted?'소리 켜기':'소리 끄기');
  if (!muted) sound('switch');
};
$('full').hidden = !document.fullscreenEnabled;
$('full').onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch { $('full').hidden = true; }
};
document.onfullscreenchange = () => {
  const big = document.fullscreenElement;
  icon('full',big?'shrink':'expand',big?'전체 화면 종료':'전체 화면');
};

const noise = $('noise'), ctx = noise.getContext('2d',{alpha:false});
let lastNoise = 0, staticUntil = 0;
function grain(now) {
  if (reducedMotion || now-lastNoise<70) return;
  lastNoise = now;
  const strong = now < staticUntil;
  const img = ctx.createImageData(noise.width,noise.height);
  const pixels = new Uint32Array(img.data.buffer);
  for (let i=0; i<pixels.length; i++) pixels[i]=0xff000000 | (Math.random()*256|0)*0x10101;
  ctx.putImageData(img,0,0);
  noise.style.opacity = strong ? .38 : mode==='menu' ? .058 : .09;
  if (strong || Math.random()<.06) {
    ctx.fillStyle = '#ffffff57';
    ctx.fillRect(0,Math.random()*noise.height,noise.width,strong?8:1);
  }
}
function resize() {
  noise.width = Math.min(800,Math.ceil(innerWidth/2));
  noise.height = Math.min(580,Math.ceil(innerHeight/2));
}
window.addEventListener('resize',resize);
resize();
function disturb(ms=115) { staticUntil = performance.now()+ms; }
function flash() {
  if (!reducedMotion) $('flash').animate([{background:'#dfefe4aa'},{background:'transparent'}],{duration:230});
}

function showManual(event) {
  const help = event.currentTarget.id === "help";
  $("begin").hidden = help;
  $("gotIt").hidden = !help;
  unlock();
  sound('switch');
  $('manual').showModal();
  $(help?'gotIt':'begin').focus({preventScroll:true});
}
$('start').onclick = $('help').onclick = showManual;
$('gotIt').onclick = document.querySelector('.close').onclick = () => $('manual').close();
function closeDialogs() { document.querySelectorAll('dialog[open]').forEach(el=>el.close()); }
function start() {
  closeDialogs();
  unlock();
  sound('switch');
  holding = false;
  run = {
    t:0, cam:0, fear:0, caught:0, misses:0, blocked:0, door:null,
    knocks:[random(19,25),random(47,53),random(72,79),random(96,103),random(119,125)],
    ghost:null, next:3.2, cooldown:0, message:'', until:0
  };
  setMode('play');
  selectCamera(0,true);
  say('오전 6시까지 감시하세요',3);
  render();
}
$('begin').onclick = $('retry').onclick = start;
function pause() {
  if (mode!=='play') return;
  holding = false;
  setMode('paused');
  context?.suspend();
  $('paused').showModal();
}
function resume() {
  $('paused').close();
  context?.resume();
  setMode('play');
}
$('pauseGame').onclick = pause;
$('resume').onclick = resume;
$('paused').oncancel = e => { e.preventDefault(); resume(); };
document.addEventListener('visibilitychange',()=>{
  if (document.hidden) {
    pause();
    context?.suspend();
  } else if (mode!=='paused') context?.resume();
});
window.addEventListener('blur',()=>{ holding=false; });
function home() {
  closeDialogs();
  holding = false;
  run = null;
  context?.resume();
  for(const key in sources) if (key!=='room') sources[key].stop();
  setMode('menu');
}
document.querySelectorAll('.back').forEach(button=>button.onclick=home);
$('result').oncancel = home;

rooms.forEach((room,i)=>{
  const button = document.createElement('button');
  button.innerHTML = '<span>CAM 0'+(i+1)+'</span>'+room;
  button.onclick = () => selectCamera(i);
  $('cams').append(button);
});
function selectCamera(i, initial=false) {
  if (mode!=='play' || run.door || run.intrusion || (!initial && i===run.cam)) return;
  run.cam = i;
  disturb();
  if (!initial) sound('switch',random(.8,1.15));
  $('scene').style.backgroundPosition = positions[i];
  $('location').textContent = 'CAM 0'+(i+1)+'  /  '+rooms[i];
  [...$('cams').children].forEach((el,j)=>el.setAttribute('aria-pressed',j===i));
  drawGhost();
}
function say(message,seconds,alert=false) {
  run.message = message;
  run.until = run.t+seconds;
  run.alert = alert;
}
function nextGhost() {
  run.ghost = null;
  run.next = run.t + random(3.1,5.5)-run.t/duration*1.65;
}
function spawn() {
  const first = run.caught===0;
  const cam = first ? 3 : pick([0,1,2,3].filter(i=>i!==run.cam));
  run.ghost = {
    cam, age:0, step:0, mirror:Math.random()<.5,
    hangs:!first && Math.random()<.23, moves:run.t>48 && Math.random()<.42,
    x:pick([[44,58,68],[47,51,56],[40,51,61],[45,51,56]][cam])
  };
  disturb(160);
  if (first || Math.random()<.62) sound('breath',random(.72,1));
}
function drawGhost() {
  const g = run.ghost, el = $('ghost');
  el.hidden = !g || run.cam!==g.cam || !!run.door;
  if (el.hidden) return;
  const h = [34,52,84,187][g.step];
  const foot = [57,72,95,193][g.step];
  el.style.height = h+'%';
  el.style.top = (g.hangs ? (g.step===3 ? -104 : -h*.13) : foot-h)+'%';
  el.style.left = (g.step>1 ? 51 : g.x)+'%';
  el.style.transform = 'translateX(-50%) scale('+(g.mirror?-1:1)+','+(g.hangs?-1:1)+')';
}
function shoot() {
  if (mode!=='play' || run.door || run.intrusion || run.t<run.cooldown) return;
  run.cooldown = run.t+.68;
  flash();
  sound('switch',.58);
  if (run.ghost && run.cam===run.ghost.cam) {
    run.caught++;
    run.fear = Math.max(0,run.fear-10);
    sources.breath?.stop();
    say('포착 성공   /   '+pad(run.caught),1.65);
    nextGhost();
  } else {
    run.fear+=18;
    run.misses++;
    say('아무것도 없다   ·   공포 +18',1.25,true);
    if (run.fear>=100) return finish(false,'빈 방을 너무 많이 촬영했다.');
  }
  render();
}
$('snap').onclick = shoot;
$('monitor').style.pointerEvents = 'auto';
$('monitor').onclick = () => { if(run?.ghost?.cam===run?.cam) shoot(); };
function knock() {
  run.knocks.shift();
  const limit = 6.8-run.t/62;
  run.door = {left:limit, limit, progress:0};
  holding = false;
  sound('knock',random(.78,1.05));
  disturb();
  $('entry').hidden=false;
  $('monitor').hidden=true;
  $('location').textContent='경비실';
}
function defend(dt) {
  const door = run.door;
  door.left -= dt;
  door.progress = Math.max(0,door.progress + (holding ? dt : -dt*1.5));
  if (door.progress>=2) {
    holding=false;
    run.blocked++;
    run.door=null;
    $('entry').hidden=true;
    $('monitor').hidden=false;
    sound('switch');
    selectCamera(run.cam,true);
    if (run.blocked===3) {
      run.intrusion = 3.2;
      $('intrusion').hidden=false;
      $('intrusion').firstElementChild.hidden=true;
      $('location').textContent='CAM 05  /  경비실';
      say('여기엔 카메라가 없는데',3.2,true);
    } else say('발소리가 멀어진다',1.3);
  } else if (door.left<=0) finish(false,'경비실 문이 열렸다. 다음엔 2초 동안 길게 누르세요.');
}
$('hold').onpointerdown = e=>{
  if (mode!=='play' || !run.door) return;
  e.preventDefault();
  $('hold').setPointerCapture(e.pointerId);
  holding=true;
};
$('hold').onlostpointercapture = $('hold').onpointerup = $('hold').onpointercancel = ()=>holding=false;
$('hold').oncontextmenu = e=>e.preventDefault();
document.addEventListener('keydown',e=>{
  if (mode!=='play' || e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.code==='Escape' || e.code==='KeyP') {e.preventDefault();pause();return;}
  if (e.code==='Space') {
    e.preventDefault();
    if (e.repeat) return;
    if (run.door) holding=true;
    else shoot();
  } else if (/^[1-4]$/.test(e.key)) selectCamera(+e.key-1);
  else if (e.key==='ArrowRight' || e.key==='ArrowLeft') selectCamera((run.cam+(e.key==='ArrowRight'?1:3))%4);
});
document.addEventListener('keyup',e=>{ if(e.code==='Space') holding=false; });

function stamp(seconds) {
  const t = Math.floor(seconds);
  return pad(3+Math.floor(t/3600))+':'+pad(Math.floor(t/60)%60)+':'+pad(t%60);
}
function render() {
  const time = stamp(run.t*80);
  if ($('clock').textContent!==time) $('clock').textContent=time;
  $('level').textContent = Math.ceil(run.fear)+'%';
  $('fear').style.width = run.fear+'%';
  $('danger').style.opacity = run.fear/100;
  $('console').hidden = !!run.door || !!run.intrusion;
  $('doorPanel').hidden = !run.door;
  $('snap').disabled = run.cooldown>run.t;
  $('callout').hidden = !!run.door;
  if (run.door) {
    $('deadline').firstElementChild.style.width = (100*run.door.left/run.door.limit)+'%';
    $('hold').style.setProperty('--fill',run.door.progress/2);
    return;
  }
  drawGhost();
  const g=run.ghost;
  let message = '', alert=false;
  if (run.t<run.until) {message=run.message;alert=run.alert;}
  else if (g) {
    alert=true;
    message = g.step>=2 ? '너무 가깝다' : '움직임 감지';
    if (!run.caught) message = run.cam===g.cam ? '지금 촬영하세요' : '움직임 감지   /   CAM 04 확인';
  }
  if ($('callout').textContent!==message) $('callout').textContent=message;
  $('callout').classList.toggle('alert',alert);
}
function update(dt) {
  run.t = Math.min(duration, run.t+dt);
  if (run.t>=duration) return finish(true);
  // Interrupt the feed once. Neither danger nor the ghost advances during the cut.
  if (run.intrusion) {
    const before=run.intrusion;
    run.intrusion=Math.max(0,before-dt);
    if (before>1.45 && run.intrusion<=1.45) {
      disturb(170);
      sound('breath',1.15);
      $('intrusion').firstElementChild.hidden=false;
    }
    if (!run.intrusion) {
      $('intrusion').hidden=true;
      selectCamera(run.cam,true);
      sound('switch');
    }
  } else if (run.door) defend(dt);
  else if (run.t>=run.knocks[0]) {
    knock();
  } else if (run.ghost) {
    const g=run.ghost;
    g.age+=dt*(1+run.t/duration*.65);
    const step = g.age>8 ? 3 : g.age>5 ? 2 : g.age>2.7 ? 1 : 0;
    if (step!==g.step) {
      g.step=step;
      if (step===1 && g.moves) {
        g.cam=pick([0,1,2,3].filter(i=>i!==g.cam));
        g.x=50;
        say('다른 곳으로 옮겨 갔다',1.4,true);
        disturb();
      } else if (g.cam===run.cam) disturb();
      if (step===2) sound('breath',.76);
    }
    if (g.age>1.6) run.fear += dt*[5,8,12,20][step]*(1+run.t/duration*.6);
    if (run.fear>=100) return finish(false,'화면 속 형체가 당신을 먼저 찾아냈다.');
  } else if(run.t>=run.next) spawn();
  if (mode==='play') render();
}
function finish(win, reason) {
  holding=false;
  sources.breath?.stop();
  $('ending').textContent = (win?'END OF SHIFT':'SIGNAL LOST')+'   /   '+stamp(run.t*80);
  $('outcome').textContent = win?'근무 종료':'신호 끊김';
  $('reason').textContent = win ? '아침이 밝았다. 퇴근 기록에는 두 사람이 찍혀 있다.' : reason;
  $('record').textContent='형체 포착 '+run.caught+'회  ·  오촬영 '+run.misses+'회  ·  방어 '+run.blocked+'회';
  if (!win) {
    setMode('death');
    sound('scare');
    disturb(175);
  } else {
    setMode('result');
    $('result').showModal();
  }
}
function tick(now) {
  const dt=Math.min(.15,Math.max(0,(now-last)/1000));
  last=now;
  grain(now);
  if (mode==='play') update(dt);
  else if (mode==='menu') {
    menuTime+=dt;
    const time=stamp(menuTime%3600);
    if ($('clock').textContent!==time) $('clock').textContent=time;
  } else if (mode==='death') {
    run.deathTime=(run.deathTime||0)+dt;
    if (run.deathTime>1.4) {
      setMode('result');
      $('result').showModal();
    }
  }
  requestAnimationFrame(tick);
}
for (const name of ['face','door','feeds']) new Image().src='assets/'+name+'.jpg';
requestAnimationFrame(tick);
