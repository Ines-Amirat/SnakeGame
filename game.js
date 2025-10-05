(() => {
  // ---------- Helpers ----------
  const $ = (sel) => document.querySelector(sel);
  const clamp = (v,min,max)=>Math.max(min,Math.min(max,v));
  const randInt = (min,max)=>Math.floor(Math.random()*(max-min+1))+min;

  // ---------- Audio (WebAudio, pas de fichiers externes) ----------
  const AudioKit = (() => {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const beep = (freq=440, dur=0.08, type='sine', gain=0.035) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type; o.frequency.value = freq;
      g.gain.value = gain;
      o.connect(g); g.connect(ctx.destination);
      o.start();
      o.stop(ctx.currentTime + dur);
    };
    return {
      eat(){ beep(540, 0.10, 'triangle', 0.04); },
      step(){ beep(200, 0.04, 'square', 0.02); },
      over(){ beep(120, 0.35, 'sawtooth', 0.06); setTimeout(()=>beep(100, 0.35, 'sawtooth', 0.06), 120); }
    }
  })();

  // ---------- DOM ----------
  const canvas = $('#game');
  const ctx = canvas.getContext('2d');
  const scoreEl = $('#score');
  const bestEl  = $('#best');
  const speedLabel = $('#speedLabel');
  const overlay = $('#overlay');
  const overlayTitle = $('#overlayTitle');
  const overlayMsg = $('#overlayMsg');
  const overlayStart = $('#overlayStart');

  const startBtn = $('#startBtn');
  const pauseBtn = $('#pauseBtn');
  const resetBtn = $('#resetBtn');

  const wallModeSel = $('#wallMode');
  const speedSel = $('#speed');
  const themeSel = $('#theme');

  // ---------- Board/Grid ----------
  const COLS = 20;         // 20 x 20
  const ROWS = 20;
  const CELL = canvas.width / COLS; // 600/20 = 30px

  // ---------- Game State ----------
  let snake, dir, nextDir, food, running=false, paused=false;
  let score=0, best=Number(localStorage.getItem('snake_best')||0);
  let baseSpeed = 5.5;     // cellules/sec
  let speedFactor = parseFloat(speedSel.value); // selector
  let stepMs = 1000/(baseSpeed*speedFactor);
  let acc=0, last=0;

  bestEl.textContent = best;

  function reset() {
    const startX = Math.floor(COLS/2);
    const startY = Math.floor(ROWS/2);
    snake = [
      {x:startX, y:startY},
      {x:startX-1, y:startY},
      {x:startX-2, y:startY},
    ];
    dir = {x:1, y:0};
    nextDir = {x:1, y:0};
    score = 0;
    scoreEl.textContent = score;
    paused = false;
    placeFood();
    acc=0; last=performance.now();
    updateSpeedLabel();
    draw(true);
  }

  function placeFood(){
    while(true){
      const fx = randInt(0, COLS-1);
      const fy = randInt(0, ROWS-1);
      if(!snake.some(s => s.x===fx && s.y===fy)){
        food = {x:fx, y:fy};
        return;
      }
    }
  }

  function start() {
    if (running) return;
    running = true;
    paused = false;
    overlay.hidden = true;
    last = performance.now();
    requestAnimationFrame(loop);
  }

  function pauseToggle(){
    if (!running) return;
    paused = !paused;
    if (!paused){
      overlay.hidden = true;
      last = performance.now();
      requestAnimationFrame(loop);
    } else {
      showOverlay("Pause", "Appuie sur Espace pour continuer.");
    }
  }

  function gameOver(){
    running = false;
    paused = false;
    AudioKit.over();
    if (score > best){
      best = score;
      localStorage.setItem('snake_best', best);
      bestEl.textContent = best;
    }
    showOverlay("Game Over 💀", "Appuie sur Entrée ou clique sur Rejouer.");
  }

  // ---------- Loop ----------
  function loop(ts){
    if (!running) return;
    const delta = ts - last;
    last = ts;
    acc += delta;

    while (acc >= stepMs){
      step();
      acc -= stepMs;
    }
    draw(false);
    if (running && !paused) requestAnimationFrame(loop);
  }

  function step(){
    // appliquer la direction tampon pour éviter les inversions instantanées
    dir = nextDir;

    const head = snake[0];
    let nx = head.x + dir.x;
    let ny = head.y + dir.y;

    // murs / wrap
    if (wallModeSel.value === 'wrap'){
      nx = (nx + COLS) % COLS;
      ny = (ny + ROWS) % ROWS;
    } else {
      if (nx < 0 || nx >= COLS || ny < 0 || ny >= ROWS){
        gameOver();
        return;
      }
    }

    const newHead = {x:nx, y:ny};

    // collision corps
    if (snake.some(s => s.x===newHead.x && s.y===newHead.y)){
      gameOver();
      return;
    }

    snake.unshift(newHead);

    // manger ?
    if (newHead.x===food.x && newHead.y===food.y){
      score += 10;
      scoreEl.textContent = score;
      placeFood();
      speedUp();
      AudioKit.eat();
    } else {
      snake.pop();
      AudioKit.step();
    }
  }

  function speedUp(){
    // augmentation légère avec plafond
    baseSpeed = clamp(baseSpeed + 0.12, 5.5, 12);
    stepMs = 1000/(baseSpeed*speedFactor);
    updateSpeedLabel();
  }

  function updateSpeedLabel(){
    speedLabel.textContent = (speedFactor*Math.round(baseSpeed*10)/55).toFixed(2)+"x";
  }

  // ---------- Draw ----------
  function draw(){
    // fond
    ctx.clearRect(0,0,canvas.width,canvas.height);
    drawGrid();

    // nourriture
    drawFood(food);

    // serpent
    for (let i=snake.length-1; i>=0; i--){
      const s = snake[i];
      const isHead = i===0;
      drawCell(s.x, s.y, isHead ? '#5eead4' : '#60a5fa', isHead);
    }
  }

  function drawGrid(){
    // léger motif de grille
    ctx.save();
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(255,255,255,.05)';
    for (let x=1; x<COLS; x++){
      ctx.beginPath();
      ctx.moveTo(x*CELL + 0.5, 0);
      ctx.lineTo(x*CELL + 0.5, canvas.height);
      ctx.stroke();
    }
    for (let y=1; y<ROWS; y++){
      ctx.beginPath();
      ctx.moveTo(0, y*CELL + 0.5);
      ctx.lineTo(canvas.width, y*CELL + 0.5);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawCell(cx, cy, color, head=false){
    const x = cx*CELL;
    const y = cy*CELL;
    const r = 8;

    // corps
    ctx.save();
    ctx.fillStyle = color;
    roundRect(ctx, x+3, y+3, CELL-6, CELL-6, r);
    ctx.fill();

    // éclat
    ctx.globalAlpha = .25;
    ctx.fillStyle = '#ffffff';
    roundRect(ctx, x+6, y+6, CELL-12, CELL-18, r/1.5);
    ctx.fill();
    ctx.restore();

    // yeux pour la tête
    if (head){
      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,.65)';
      const eyeR = 3.5;
      const cx1 = x + CELL/2 + (dir.x*4) + (dir.y===0 ? 6 : 3);
      const cy1 = y + CELL/2 - 6 + (dir.y*4);
      const cx2 = x + CELL/2 + (dir.x*4) - (dir.y===0 ? 6 : 3);
      const cy2 = y + CELL/2 - 6 + (dir.y*4);
      circle(cx1, cy1, eyeR);
      circle(cx2, cy2, eyeR);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawFood(f){
    const x = f.x*CELL + CELL/2;
    const y = f.y*CELL + CELL/2;
    ctx.save();
    // pomme
    ctx.beginPath();
    ctx.fillStyle = '#f43f5e';
    ctx.arc(x, y, CELL*0.32, 0, Math.PI*2);
    ctx.fill();
    // reflet
    ctx.globalAlpha=.25;
    ctx.beginPath();
    ctx.fillStyle='#fff';
    ctx.arc(x-5, y-6, CELL*0.12, 0, Math.PI*2);
    ctx.fill();
    // feuille
    ctx.globalAlpha=1;
    ctx.strokeStyle='#16a34a';
    ctx.lineWidth=3;
    ctx.beginPath();
    ctx.moveTo(x, y - CELL*0.32);
    ctx.quadraticCurveTo(x+8, y-28, x+14, y-18);
    ctx.stroke();
    ctx.restore();
  }

  function roundRect(ctx, x, y, w, h, r){
    const rr = Math.min(r, w/2, h/2);
    ctx.beginPath();
    ctx.moveTo(x+rr, y);
    ctx.arcTo(x+w, y, x+w, y+h, rr);
    ctx.arcTo(x+w, y+h, x, y+h, rr);
    ctx.arcTo(x, y+h, x, y, rr);
    ctx.arcTo(x, y, x+w, y, rr);
    ctx.closePath();
  }
  function circle(x,y,r){ ctx.moveTo(x+r,y); ctx.arc(x,y,r,0,Math.PI*2); }

  // ---------- Controls ----------
  function setDirection(nx, ny){
    // empêcher demi-tour
    if (nx === -dir.x && ny === -dir.y) return;
    nextDir = {x:nx, y:ny};
  }

  window.addEventListener('keydown', (e) => {
    if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' '].includes(e.key)) e.preventDefault();
    switch(e.key){
      case 'ArrowUp': case 'w': case 'W': setDirection(0,-1); break;
      case 'ArrowDown': case 's': case 'S': setDirection(0,1); break;
      case 'ArrowLeft': case 'a': case 'A': setDirection(-1,0); break;
      case 'ArrowRight': case 'd': case 'D': setDirection(1,0); break;
      case ' ': pauseToggle(); break;
      case 'Enter': if (!running) { reset(); start(); } break;
    }
  });

  document.querySelectorAll('.padbtn').forEach(btn=>{
    btn.addEventListener('click', ()=>{
      const d = btn.dataset.dir;
      if (d==='up') setDirection(0,-1);
      if (d==='down') setDirection(0,1);
      if (d==='left') setDirection(-1,0);
      if (d==='right') setDirection(1,0);
    });
  });

  startBtn.addEventListener('click', ()=>{ if(!running){ reset(); start(); } });
  pauseBtn.addEventListener('click', ()=> pauseToggle());
  resetBtn.addEventListener('click', ()=>{ running=false; reset(); showOverlay("Prêt ?", "Appuie sur Entrée ou clique sur Jouer."); });

  overlayStart.addEventListener('click', ()=>{ reset(); start(); });

  wallModeSel.addEventListener('change', ()=>{ /* no-op live */ });
  speedSel.addEventListener('change', ()=>{
    speedFactor = parseFloat(speedSel.value);
    stepMs = 1000/(baseSpeed*speedFactor);
    updateSpeedLabel();
  });

  themeSel.addEventListener('change', ()=>{
    const t = themeSel.value;
    if (t==='light'){
      setVar('--bg', '#f5f7fb');
      setVar('--panel-2', '#ffffff');
      setVar('--text', '#0d1b2a');
      setVar('--muted', '#4b5563');
      setVar('--accent', '#22c55e');
      setVar('--accent-2', '#3b82f6');
    } else if (t==='retro'){
      setVar('--bg', '#0a0e12');
      setVar('--panel-2', '#0a0e12');
      setVar('--text', '#caffbf');
      setVar('--muted', '#9ad1b3');
      setVar('--accent', '#ffd166');
      setVar('--accent-2', '#06d6a0');
    } else {
      // dark par défaut
      setVar('--bg', '#0b0f14');
      setVar('--panel-2', '#0f1521');
      setVar('--text', '#e7eef8');
      setVar('--muted', '#9db0c7');
      setVar('--accent', '#5eead4');
      setVar('--accent-2', '#60a5fa');
    }
  });

  function setVar(name, value){
    document.documentElement.style.setProperty(name, value);
  }

  function showOverlay(title,msg){
    overlayTitle.textContent = title;
    overlayMsg.innerHTML = msg;
    overlay.hidden = false;
  }

  // ---------- Init ----------
  reset();
  showOverlay("Prêt ?", "Appuie sur <b>Entrée</b> ou clique sur <b>Jouer</b>.");
})();
