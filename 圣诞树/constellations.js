// Each figure is a small star chart. Only the selected stars form the bright knots.
window.createSkyFigures = function createSkyFigures({ state, sprites, redrawStill, chime, revealTime }) {
  const deer = {
    button: document.getElementById('sky-deer'),
    color: '#f3d3a1', light: 'gold', note: 659.25,
    points: [
      [30,65],[66,65],[92,56],[111,34],[120,32],[139,43],[129,48],[115,47],
      [99,77],[110,87],[133,89],[105,97],[122,109],[69,82],[49,82],[26,100],
      [7,97],[48,99],[31,114],[18,52],[100,23],[90,8],[89,2],[91,24],[80,15],
      [112,19],[123,9],[124,2],[106,11],[109,43]
    ],
    lines: [
      [19,0,1,2,3,4,5,6,7,8,13,14,0],[0,15,16],[14,17,18],
      [8,9,10],[8,11,12],[3,20,21,22],[20,23,24],[3,25,26,27],[25,28],[2,29,3]
    ],
    facets: [[0,1,14],[1,2,8],[2,3,7]],
    stars: [0,2,3,5,8,10,13,15,18,20,22,26],
    beacon: 5, width: 150, height: 120
  };
  const bird = {
    button: document.getElementById('sky-bird'),
    color: '#b7e1e8', light: 'ice', note: 880,
    points: [
      [6,52],[21,45],[31,45],[48,48],[65,28],[105,3],[91,29],[71,54],
      [89,58],[137,48],[113,65],[140,76],[89,69],[65,66],[82,87],[94,111],
      [66,93],[47,70],[34,62],[20,59]
    ],
    lines: [
      [0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,0],
      [3,7],[7,13],[13,17],[8,10]
    ],
    facets: [[3,4,5],[3,7,13],[13,15,17]],
    stars: [0,2,3,4,5,7,8,9,12,13,15,17],
    beacon: 0, width: 145, height: 115
  };
  const figures = [deer,bird];
  const duration = 2150;
  const clamp = x => Math.min(1,Math.max(0,x));

  // The same bounds drive painting, touch targets and the keyboard focus ring.
  function resize(layout) {
    const { w, h, treeH, topY, portrait } = layout;
    const width = portrait ? Math.min(w*.24, 116) : Math.min(w*.145, h*.21, 185);
    for (const f of figures) {
      const left = f === deer;
      f.scale = width/f.width;
      f.x = w*(left ? .155 : .845);
      f.y = topY+treeH*(left ? .33 : .13);
      Object.assign(f.button.style, {
        left: f.x+'px', top: f.y+'px', width: width+'px', height: f.height*f.scale+'px'
      });
    }
  }

  function repaint() {
    if (state.reduced && state.layout) redrawStill();
  }
  for (const f of figures) {
    f.start = -Infinity;
    f.button.addEventListener('click',() => {
      const now = performance.now();
      if (state.studio?.active || now-f.start < duration) return;
      f.start = now;
      chime(f.note);
      if (state.reduced) {
        repaint();
        window.setTimeout(repaint,duration+16);
      }
    });
    f.button.addEventListener('pointerenter',e => {
      f.hover = e.pointerType !== 'touch';
      repaint();
    });
    f.button.addEventListener('pointerleave',() => { f.hover = false; repaint(); });
    f.button.addEventListener('focus',repaint);
    f.button.addEventListener('blur',repaint);
  }

  function chart(ctx,f,age,reveal,time) {
    const active = age >= 0 && age < duration;
    const pulse = active ? (state.reduced ? 1 : clamp(age/260)*clamp((duration-age)/800)) : 0;
    const highlighted = f.hover || f.button.matches(':focus-visible');
    const strength = Math.max(pulse,highlighted ? .55 : 0);
    const gesture = active && !state.reduced && age < 560 ? Math.sin(Math.PI*age/560) : 0;
    let points = f.points;
    ctx.save();
    ctx.translate(f.x-f.width*f.scale/2,f.y-f.height*f.scale/2);
    ctx.scale(f.scale,f.scale);
    if (gesture && f === deer) {
      ctx.translate(70,65-6*gesture);
      ctx.rotate(-.065*gesture);
      ctx.translate(-70,-65);
    } else if (gesture) {
      // Fold the swallow's two wings towards their roots for one wingbeat.
      points = f.points.map(([x,y],i) => {
        if (i >= 4 && i <= 6) return [x+3*gesture, y+(50-y)*.34*gesture];
        if (i >= 14 && i <= 16) return [x+2*gesture, y+(66-y)*.32*gesture];
        return [x,y];
      });
    }
    ctx.strokeStyle = ctx.fillStyle = f.color;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    function path(indices) {
      ctx.beginPath();
      ctx.moveTo(...points[indices[0]]);
      for (let i=1; i<indices.length; i++) ctx.lineTo(...points[indices[i]]);
    }
    ctx.globalAlpha = reveal*(.045+.08*strength);
    for (const face of f.facets) { path(face); ctx.fill(); }
    ctx.lineWidth = .85/f.scale;
    ctx.globalAlpha = reveal*(.43+.38*strength);
    for (const line of f.lines) { path(line); ctx.stroke(); }

    // A narrow band of light crosses the chart from the tail to the guiding star.
    const sweep = f === deer ? age/700 : 1-age/700;
    if (active && !state.reduced && age < 780) {
      const center = sweep*f.width;
      const gleam = ctx.createLinearGradient(center-19,0,center+19,0);
      gleam.addColorStop(0,'transparent');
      gleam.addColorStop(.5,f.color);
      gleam.addColorStop(1,'transparent');
      ctx.strokeStyle = gleam;
      ctx.globalAlpha = reveal;
      ctx.lineWidth = 1.45/f.scale;
      for (const line of f.lines) { path(line); ctx.stroke(); }
    }
    for (const index of f.stars) {
      const [x,y] = points[index];
      const wave = active && !state.reduced ? Math.max(0,1-6*Math.abs(x/f.width-sweep)) : 0;
      const main = index === f.beacon;
      const radius = Math.max(.78/f.scale,main ? 1.85 : 1.07) + wave*.85;
      ctx.globalAlpha = reveal*(.20+.28*strength+.25*wave);
      const glowSize = (main ? 17 : 9) + wave*9;
      ctx.drawImage(sprites.glow[f.light],x-glowSize/2,y-glowSize/2,glowSize,glowSize);
      ctx.globalAlpha = reveal*(.81+.18*strength);
      ctx.beginPath();
      ctx.arc(x,y,radius,0,2*Math.PI);
      ctx.fill();
      if (main) {
        const twinkle = state.reduced ? .5 : .5+.5*Math.cos(time*.9+(f===bird ? 2 : 0));
        const size = 16+6*twinkle+8*strength;
        ctx.drawImage(sprites.flare[f.light],x-size/2,y-size/2,size,size);
      }
    }
    ctx.restore();
  }

  function sendStar(ctx,f,age,target) {
    if (age < 560 || age >= duration) return;
    const [bx,by] = f.points[f.beacon];
    const x0 = f.x+(bx-f.width/2)*f.scale;
    const y0 = f.y+(by-f.height/2)*f.scale;
    const dx = target.x-x0, dy = target.y-y0;
    const arc = Math.min(Math.abs(dx)*.20,state.layout.treeH*.18);
    const progress = clamp((age-560)/1050);
    // The comet leaves only a short tail; the space between the figures stays open.
    const x = t => x0+dx*t;
    const y = t => y0+dy*t-4*arc*t*(1-t);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    if (progress < 1) {
      ctx.strokeStyle = f.color;
      ctx.lineWidth = 1.3;
      ctx.lineCap = 'round';
      const tail = Math.min(progress,.11);
      for (let i=0; i<8; i++) {
        const a = progress-tail+tail*i/8, b = a+tail/8;
        ctx.globalAlpha = .62*(i+1)/8;
        ctx.beginPath();
        ctx.moveTo(x(a),y(a));
        ctx.lineTo(x(b),y(b));
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      ctx.drawImage(sprites.flare[f.light],x(progress)-11,y(progress)-11,22,22);
    } else {
      const fade = clamp(1-(age-1610)/540);
      const size = state.layout.treeH*(.14+.08*(1-fade));
      ctx.globalAlpha = fade*.75;
      ctx.drawImage(sprites.flare[f.light],target.x-size/2,target.y-size/2,size,size);
    }
    ctx.restore();
  }

  function draw(ctx,time,target) {
    const reveal = state.reduced ? 1 : clamp((time-revealTime)/1.1);
    const now = performance.now();
    for (const f of figures) {
      const age = now-f.start;
      chart(ctx,f,age,reveal,time);
      if (!state.reduced) {
        sendStar(ctx,f,age,target);
      } else if (age < duration) {
        const size = state.layout.treeH*.17;
        ctx.save();
        ctx.globalAlpha = .68;
        ctx.drawImage(sprites.flare[f.light],target.x-size/2,target.y-size/2,size,size);
        ctx.restore();
      }
    }
  }
  return { resize, draw };
};
