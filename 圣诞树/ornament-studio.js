// The drawing board and the pendants share the same little luminous ink texture.
window.createOrnamentStudio = function createOrnamentStudio({ state, view, redraw, land }) {
  const canvas = document.getElementById('sketch');
  const ink = canvas.getContext('2d');
  const toggle = document.getElementById('sketch-toggle');
  const guide = document.getElementById('sketch-guide');
  const help = document.getElementById('sketch-help');
  const undo = document.getElementById('sketch-undo');
  const status = document.getElementById('sketch-status');
  const colors = ['#ffca75', '#a7e6f2', '#ffb1bc'];
  const storageKey = 'noel.handmade.v1';
  const limit = 8;
  const charms = [];
  let active = false;
  let pointer = null;
  let points = [];
  let flight = null;
  let toastTimer = 0;
  const nextColor = () => colors[(colors.indexOf(charms.at(-1)?.color)+1)%colors.length];

  function announce(message) {
    clearTimeout(toastTimer);
    status.textContent = message;
    toastTimer = setTimeout(() => { status.textContent = ''; }, 2900);
  }

  function trace(g, path, color, width) {
    g.strokeStyle = color;
    g.lineWidth = width;
    g.lineJoin = 'round';
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(...path[0]);
    for (let i = 1; i < path.length; i++) g.lineTo(...path[i]);
    g.stroke();
  }

  function makeTile(path, color) {
    const tile = document.createElement('canvas');
    tile.width = tile.height = 256;
    const g = tile.getContext('2d');
    const top = path.reduce((a,b) => a[1] <= b[1] ? a : b);
    trace(g, [[128,2],[128,12],top], '#dec18d', 2.6);
    g.strokeStyle = '#fff1cb';
    g.beginPath();
    g.arc(128,7,4,0,Math.PI*2);
    g.stroke();
    g.shadowColor = color;
    g.shadowBlur = 14;
    trace(g,path,color,9);
    g.shadowBlur = 0;
    trace(g,path,'#fff6da',3.8);
    // Small soldered beads give the wire a highlight even when the tree is still.
    for (const fraction of [0,.29,.68,1]) {
      const [x,y] = path[Math.round((path.length-1)*fraction)];
      g.fillStyle = '#fff9e7';
      g.beginPath();
      g.arc(x,y,4.7,0,Math.PI*2);
      g.fill();
    }
    return tile;
  }

  function save() {
    try {
      const records = charms.map(({ path, color, anchor, size }) => ({ path, color, anchor, size }));
      sessionStorage.setItem(storageKey,JSON.stringify(records));
    } catch { /* Drawing still works when session storage is unavailable. */ }
  }
  try {
    const records = JSON.parse(sessionStorage.getItem(storageKey) || '[]');
    for (const record of records.slice(-limit)) {
      const validVector = (v,n,bound) => Array.isArray(v) && v.length === n &&
        v.every(value => Number.isFinite(value) && Math.abs(value) <= bound);
      if (!validVector(record.anchor,3,1) || !colors.includes(record.color) ||
          !(record.size > .05 && record.size < .25) || !Array.isArray(record.path) ||
          record.path.length < 2 || record.path.length > 192 ||
          !record.path.every(p => validVector(p,2,256))) continue;
      charms.push({ ...record, tile: makeTile(record.path,record.color) });
    }
  } catch { /* A fresh tab starts with an undecorated tree. */ }

  function resizeBoard() {
    const w = Math.round(state.width*state.dpr);
    const h = Math.round(state.height*state.dpr);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    ink.setTransform(state.dpr,0,0,state.dpr,0,0);
  }

  function clearBoard() {
    ink.clearRect(0,0,state.width,state.height);
  }

  function setActive(on) {
    if (pointer !== null && canvas.hasPointerCapture(pointer)) canvas.releasePointerCapture(pointer);
    pointer = null;
    points = [];
    active = on;
    document.body.classList.toggle('is-sketching',on);
    toggle.setAttribute('aria-pressed',String(on));
    toggle.querySelector('span').textContent = on ? '取消绘制' : '画个挂饰';
    guide.hidden = !on;
    undo.hidden = !charms.length;
    canvas.hidden = !on && !flight;
    if (on) {
      status.textContent = '';
      help.textContent = charms.length < limit ? '在夜空画一笔，松开就挂上树。' : '再画一笔，会替换最早的挂饰。';
      resizeBoard();
    }
    clearBoard();
  }

  function star(cx,cy,r) {
    return Array.from({ length:11 }, (_,i) => {
      const a = i*Math.PI/5-Math.PI/2;
      const length = i%2 ? r*.44 : r;
      return [cx+length*Math.cos(a),cy+length*Math.sin(a)];
    });
  }

  function bounds(path) {
    const xs = path.map(p=>p[0]), ys = path.map(p=>p[1]);
    const left = Math.min(...xs), right = Math.max(...xs);
    const top = Math.min(...ys), bottom = Math.max(...ys);
    return { cx:(left+right)/2, cy:(top+bottom)/2, span:Math.max(right-left,bottom-top) };
  }

  function chooseBranch(cx,cy,size) {
    const tree = view();
    const { treeH, baseY } = state.layout;
    const x = state.layout.cx + Math.max(-.19,Math.min(.19,(cx-state.layout.cx)/treeH))*treeH;
    const y = Math.max(baseY-.72*treeH, Math.min(baseY-.30*treeH,cy));
    let best, lowest = Infinity;
    for (const tip of tree.tips()) {
      if (tip[1] < .27 || tip[1] > .83) continue;
      const radius = Math.hypot(tip[0],tip[2]);
      const screen = tree.project(tip);
      if (screen.depth < .64*radius) continue;
      // Hang just outside the needles so the descending wire clears the next whorl.
      const reach = Math.max(radius+.01,.37*Math.pow((.945-tip[1]+size*.55)/.88,.85));
      const anchor = [tip[0]*reach/radius,tip[1],tip[2]*reach/radius];
      const crowded = charms.some(c => Math.hypot(...anchor.map((v,i)=>v-c.anchor[i])) < size);
      const cost = Math.hypot(screen.x-x,screen.y-y)/treeH + (crowded ? .40 : 0);
      if (cost < lowest) { lowest = cost; best = anchor; }
    }
    return best;
  }

  function remove(index) {
    const [removed] = charms.splice(index,1);
    if (removed) state.fir?.releasePendant(removed);
  }

  function settle() {
    const charm = flight.charm;
    const destination = view().project(charm.anchor);
    if (charms.length >= limit) remove(0);
    charms.push(charm);
    flight = null;
    canvas.hidden = true;
    clearBoard();
    save();
    announce('你的挂饰已挂上枝头');
    land(destination.x, destination.y+charm.size*destination.scale*.55);
  }

  function hang(path) {
    let box = bounds(path);
    if (box.span < 9) {
      path = star(box.cx,box.cy,22);
      box = bounds(path);
    }
    const count = Math.min(192,path.length);
    const normalized = Array.from({length:count},(_,i) => {
      const p = path[Math.round(i*(path.length-1)/(count-1))];
      return [128+(p[0]-box.cx)*172/box.span,145+(p[1]-box.cy)*172/box.span];
    });
    const size = Math.min(.18,Math.max(.12,54/state.layout.treeH));
    const anchor = chooseBranch(box.cx,box.cy,size);
    if (!anchor) { setActive(false); announce('树枝正在展开，请稍后再画'); return; }
    const color = nextColor();
    const charm = { anchor,size,color,path:normalized,tile:makeTile(normalized,color) };
    flight = { charm, box, start:performance.now() };
    setActive(false);
    toggle.focus({ preventScroll:true });
    if (state.reduced) { settle(); redraw(); }
  }

  function frame(now,ctx,fallback) {
    if (fallback && state.growth > .97 && charms.length) {
      const tree = view();
      ctx.save();
      for (const charm of charms) {
        const p = tree.project(charm.anchor);
        const radius = Math.hypot(charm.anchor[0],charm.anchor[2]);
        ctx.globalAlpha = Math.min(1,Math.max(0,p.depth/radius*3));
        const side = charm.size*p.scale;
        ctx.drawImage(charm.tile,p.x-side/2,p.y,side,side);
      }
      ctx.restore();
    }
    if (!flight) return;
    resizeBoard();
    clearBoard();
    const { box, charm, start } = flight;
    const t = Math.min(1,(now-start)/1100);
    const ease = t*t*(3-2*t);
    const dest = view().project(charm.anchor);
    const fromSize = box.span*256/172;
    const toSize = charm.size*dest.scale;
    const size = fromSize+(toSize-fromSize)*ease;
    const x = box.cx+(dest.x-box.cx)*ease;
    const startY = box.cy-145*fromSize/256;
    const y = startY+(dest.y-startY)*ease-Math.sin(t*Math.PI)*state.layout.treeH*.13;
    ink.drawImage(charm.tile,x-size/2,y,size,size);
    if (t >= 1) settle();
  }

  function addPoint(event) {
    const p = [event.clientX,event.clientY];
    const last = points.at(-1);
    if (last && Math.hypot(p[0]-last[0],p[1]-last[1]) < 2) return;
    points.push(p);
    if (points.length > 768) points = points.filter((_,i)=>i%2===0);
    if (last) {
      ink.shadowBlur = 8;
      ink.shadowColor = nextColor();
      trace(ink,[last,p],'#ffebbb',2.4);
      ink.shadowBlur = 0;
    } else {
      ink.fillStyle = '#fff1c9';
      ink.beginPath();
      ink.arc(...p,2.2,0,Math.PI*2);
      ink.fill();
    }
  }

  toggle.addEventListener('click',event => {
    if (flight) settle();
    setActive(!active);
    if (active && event.detail === 0) document.getElementById('sketch-star').focus({ preventScroll:true });
  });
  document.getElementById('sketch-star').addEventListener('click',() => {
    hang(star(state.width*.5,state.height*.38,30));
  });
  undo.addEventListener('click',() => {
    remove(charms.length-1);
    save();
    setActive(false);
    announce('已取下上一件挂饰');
    toggle.focus({ preventScroll:true });
    if (state.reduced) redraw();
  });
  canvas.addEventListener('pointerdown',event => {
    if (!active || pointer !== null || !event.isPrimary || event.button !== 0) return;
    event.preventDefault();
    pointer = event.pointerId;
    canvas.setPointerCapture(pointer);
    addPoint(event);
  });
  canvas.addEventListener('pointermove',event => {
    if (pointer !== event.pointerId) return;
    const samples = event.getCoalescedEvents?.();
    for (const sample of samples?.length ? samples : [event]) addPoint(sample);
  });
  canvas.addEventListener('pointerup',event => {
    if (pointer !== event.pointerId) return;
    addPoint(event);
    hang(points);
  });
  function cancelStroke() {
    if (pointer === null) return;
    pointer = null;
    points = [];
    clearBoard();
  }
  canvas.addEventListener('lostpointercapture',cancelStroke);
  canvas.addEventListener('pointercancel',cancelStroke);
  window.addEventListener('blur',cancelStroke);
  window.addEventListener('resize',() => {
    if (active) { cancelStroke(); requestAnimationFrame(resizeBoard); }
  });
  document.addEventListener('keydown',event => {
    if (event.key === 'Escape' && active) {
      setActive(false);
      toggle.focus({ preventScroll:true });
    }
  });
  return { charms, frame, get active() { return active; } };
};
