// Local WebGL renderer. Coordinates are in tree heights, with the ground at y = 0.
window.createNoelFir = function createNoelFir(random) {
  const surface = document.createElement('canvas');
  const gl = surface.getContext('webgl', { alpha: true, antialias: true, depth: true });
  if (!gl) return null;

  const tau = 2 * Math.PI;
  const vertices = [];
  const lights = [];
  const hangers = [];
  const polar = (angle, radius, y) => [Math.cos(angle) * radius, y, Math.sin(angle) * radius];
  const add = (a, b) => a.map((v, i) => v + b[i]);
  const sub = (a, b) => a.map((v, i) => v - b[i]);
  const scale = (a, s) => a.map(v => v * s);
  const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
  const unit = a => scale(a, 1 / (Math.hypot(...a) || 1));
  const radiusAt = y => 0.37 * Math.pow(Math.max(0, (0.945 - y) / 0.88), 0.85);
  const gold = [0.88, 0.56, 0.20];
  const lamp = (p, size, rgb) => lights.push(...p, ...rgb, size, random()*tau);

  // A cutout of one individual fir spray. Mipmaps average the fine needles at a distance.
  function needleTexture() {
    const tile = document.createElement('canvas');
    tile.width = 256;
    tile.height = 128;
    const ink = tile.getContext('2d');
    function stroke(x, y, ex, ey, width, shade) {
      ink.strokeStyle = 'rgb(' + shade + ',' + shade + ',' + shade + ')';
      ink.lineWidth = width;
      ink.beginPath();
      ink.moveTo(x, y);
      ink.lineTo(ex, ey);
      ink.stroke();
    }
    ink.lineCap = 'round';
    stroke(2, 64, 247, 64, 4, 77);
    // Each pair stays distinct even when a spray is only 20–40 pixels long.
    for (let i = 0; i < 19; i++) {
      const t = i / 19;
      for (const side of [-1, 1]) {
        const x = 4 + t * 231 + random()*4;
        const length = (21 + 37*Math.sin((0.15+t*0.84)*Math.PI)) * (0.82+random()*0.16);
        const dx = Math.min(249-x, length*(0.42+0.3*t));
        const dy = side * length * (1-t*0.47);
        const shade = Math.floor(149 + random()*89);
        stroke(x,64,x+dx,64+dy,4.8+random()*1.3,shade);
        stroke(x+dx*.57,64+dy*.57,x+dx+2,64+dy,2.7,Math.min(255,shade+35));
        stroke(x+2,64,x+dx*.36,64+dy*.36,3.4,85);
      }
    }
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, tile);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.generateMipmap(gl.TEXTURE_2D);
    return tex;
  }

  // Interleaved mesh layout: position, normal, colour, UV and material.
  function vertex(p, n, color, material, u = 0, v = 0) {
    vertices.push(...p, ...n, ...color, u, v, material);
  }
  function spray(root, tip, width, roll, tint) {
    const axis = unit(sub(tip, root));
    const across = unit(cross(axis, [0, 1, 0]));
    const up = unit(cross(across, axis));
    const wing = add(scale(across, Math.cos(roll)*width), scale(up, Math.sin(roll)*width));
    const normal = unit(cross(wing, axis));
    const corners = [sub(root, wing), add(root, wing), add(tip, wing), sub(tip, wing)];
    for (const i of [0,1,2,0,2,3]) {
      vertex(corners[i], normal, tint, 0, i > 1 ? 1 : 0, i === 1 || i === 2 ? 1 : 0);
    }
  }
  function surfaceOfRevolution(center, radii, color, mat, rings, segments) {
    const rows = [];
    for (let j = 0; j <= rings; j++) {
      const latitude = Math.PI*(j/rings - 0.5);
      const row = [];
      for (let i = 0; i <= segments; i++) {
        const n = polar(tau*i/segments, Math.cos(latitude), Math.sin(latitude));
        row.push([add(center, n.map((v,k) => v*radii[k])), unit(n.map((v,k) => v/radii[k]))]);
      }
      rows.push(row);
    }
    for (let j = 0; j < rings; j++) {
      for (let i = 0; i < segments; i++) {
        const a = rows[j], b = rows[j+1];
        for (const point of [a[i], b[i], b[i+1], a[i], b[i+1], a[i+1]]) {
          vertex(point[0], point[1], color, mat);
        }
      }
    }
  }

  surfaceOfRevolution([0,0.42,0], [0.021,0.43,0.021], [0.33,0.20,0.10], 1, 9, 12);
  const tiers = 21;
  for (let tier = 0; tier < tiers; tier++) {
    const t = tier/(tiers-1);
    const y = 0.119 + .819*(1-Math.pow(1-t,1.30));
    const count = Math.round(16 - 9*t);
    const phase = tier*2.39996;
    for (let j = 0; j < count; j++) {
      const a = phase + tau*(j + random()*0.26)/count;
      const start = y + (random()-0.5)*0.034*(1-0.65*t);
      const length = radiusAt(start)*(0.87+random()*0.16);
      const bend = (random()-0.5)*0.25;
      const sag = 0.014 + 0.104*(1-t);
      const axis = u => polar(a+bend*u, length*u, start + sag*(0.48 - 1.79*u + 0.84*u*u));
      hangers.push(axis(.96));
      const steps = Math.round(6 + 5*(1-t));
      const shade = 0.76 + random()*0.31;
      if (t > .46) {
        for (const f of [.25,.53,.77]) {
          const root = axis(f);
          const tip = add(root, polar(a, length*.14, .016 + length*.17));
          spray(root, tip, .005 + length*.042, a+f, [.19,.36,.22]);
        }
      }
      for (let k = 0; k < steps; k++) {
        const u = 0.11 + 0.86*k/steps;
        const root = axis(u);
        for (const side of [-1,1]) {
          const shoot = length*(0.19 + 0.19*Math.sin(Math.PI*u))*(1-0.45*u);
          const angle = a+bend*u + side*(0.53 + 0.38*(1-u) + random()*0.26);
          const tip = add(root, polar(angle, shoot, shoot*(0.22+0.31*u+(random()-0.5)*0.72)));
          const value = shade*(0.76 + u*0.31 + random()*0.16);
          const tint = scale([0.16+random()*0.085,0.34+random()*0.13,0.18+random()*0.10],value);
          spray(root, tip, shoot*(0.21+random()*0.09), side*(0.42+random()*0.95), tint);
          if (u > 0.34 && random() < 0.38) {
            lamp(add(tip,[0,.004,0]), 0.010+random()*0.024, random()<0.80 ? [1,.76,.35] : [.89,.98,1]);
          }
        }
      }
      spray(axis(.76), axis(1.06), length*.055, 0.48+random(), [.29,.5,.33]);
    }
  }
  for (let i = 0; i < 36; i++) {
    const t=i/36, a=i*2.4, y=.84+t*.11;
    const tip=polar(a,.027*(1-t)+.002,y+.021);
    spray([0,y,0],tip,.006*(1-t)+.001,a,[.27,.43,.23]);
  }

  // Gold lamé ribbon. Its changing inclination catches the light in folds.
  const turns = 5.3;
  function garlandPoint(u) {
    const a = 0.4 + tau*turns*u;
    const y = .108+.795*u+.012*Math.sin(3*a+.6)*(1-u*.65);
    const r = radiusAt(y)*(.951+.039*Math.sin(3*a+.8));
    return { a, y, r };
  }
  function ribbonEdge(u, edge) {
    const {a,y,r} = garlandPoint(u);
    const roll = 0.44+0.67*Math.sin(a*2.3+.5);
    const half = .0032*(1-.53*u);
    const normal = polar(a,Math.cos(roll),Math.sin(roll));
    return [polar(a,r+edge*half*Math.sin(roll),y-edge*half*Math.cos(roll)), normal];
  }
  for (let i = 0; i < 620; i++) {
    const u = i/620, next = (i+1)/620;
    for (const [lo,hi,color] of [[-1,-.73,[.98,.81,.45]],[-.73,.72,[.73,.46,.16]],[.72,1,[1,.82,.46]]]) {
      for (const [f,edge] of [[u,lo],[u,hi],[next,hi],[u,lo],[next,hi],[next,lo]]) {
        const [p,n] = ribbonEdge(f,edge);
        vertex(p,n,color,2);
      }
    }
    if (i%2 === 0) {
      const {a,r,y} = garlandPoint(u);
      lamp(polar(a,r+.003,y+.003), .021+random()*.015, [1,.77+random()*.14,.44]);
    }
  }

  const enamel = [[.78,.09,.135],[.91,.63,.30],[.50,.024,.061],[.89,.80,.63],[.82,.32,.17]];
  // Golden-angle spacing distributes the baubles across the visible and hidden sides.
  for (let i = 0; i < 66; i++) {
    const y = .083+.79*(1-Math.sqrt(1-(i+.5)/66));
    const a = i*2.39996+(random()-.5)*.34;
    const radius = (.012 + random()*.011)*(1-.43*y);
    const target = polar(a,radiusAt(y),y);
    let nearest = 0;
    for (let j = 1; j < hangers.length; j++) {
      if (Math.hypot(...sub(hangers[j],target)) < Math.hypot(...sub(hangers[nearest],target))) nearest=j;
    }
    const anchor = hangers.splice(nearest,1)[0];
    const p = add(anchor,[0,-radius*1.9,0]);
    surfaceOfRevolution(p,[radius,radius*1.04,radius],enamel[i%enamel.length],i%3===0 ? 3.25 : 3,14,22);
    const cap = add(p,[0,radius*1.05,0]);
    surfaceOfRevolution(cap,[radius*.32,radius*.18,radius*.32],gold,2,4,10);
    surfaceOfRevolution(add(cap,[0,radius*.43,0]),[.00075,radius*.49,.00075],gold,2,4,6);
  }

  // A solid, folded five-point star with different normals on each triangular face.
  const starY = .975;
  for (let i = 0; i < 10; i++) {
    const outline = k => {
      const a = Math.PI/2 + k*Math.PI/5, r = k%2 ? .022 : .050;
      return [Math.cos(a)*r,starY+Math.sin(a)*r,0];
    };
    const a = outline(i), b = outline(i+1);
    for (const side of [-1,1]) {
      const peak = [0,starY,side*.018];
      const normal = scale(unit(cross(sub(a,peak),sub(b,peak))),side);
      for (const p of [a,b,peak]) vertex(p,normal,[.99,.70,.28],4);
    }
  }

  const camera = `
    uniform vec2 uTurn, uScale;
    uniform float uTime, uGrowth;
    vec3 turn(vec3 p) {
      return vec3(p.x*uTurn.x-p.z*uTurn.y,p.y,p.x*uTurn.y+p.z*uTurn.x);
    }
    float opening(vec3 p) {
      float edge=uGrowth*1.14-.028-p.y+.017*sin(32.*p.x+24.*p.z);
      return smoothstep(0.,.060,edge);
    }
    vec4 project(vec3 p) {
      float lift=opening(p);
      p.xz*=.86+.14*lift;
      p.y-=.026*(1.-lift);
      float w = 1.0-p.z*.23;
      p.x += .0036*p.y*p.y*sin(uTime*.65 + p.y*2.2);
      return vec4(p.x*uScale.x,(p.y-.50-p.z*.16)*uScale.y,-p.z,w);
    }`;
  const meshVS = `attribute vec3 aPos,aNormal,aColor,aSurface;
    varying vec3 vNormal,vColor,vSurface,vPosition;
    varying float vLamp,vOpening;
    ` + camera + `
    void main(){
      vPosition = turn(aPos); vNormal = turn(aNormal);
      if(aSurface.z>4.5){
        // A little pendant suspended on a single thread can swivel on its hook.
        vPosition.x+=(aSurface.x-.5)*aNormal.x
          +.0035*aSurface.y*sin(uTime*1.55+aPos.y*23.);
        vPosition.y-=aSurface.y*aNormal.x;
      }else if(aSurface.z>3.5){
        // Keep the broad face of the topper visible from the front.
        vPosition=aPos; vNormal=aNormal;
      }
      vColor=aColor; vSurface=aSurface;
      vOpening=opening(vPosition);
      vLamp=0.;
      if(aSurface.z<.5){
        // Distance to the closest winding of the string, in object space.
        float a=atan(aPos.z,aPos.x+.000001);
        float pitch=.795/5.3;
        float strand=.108+(a-.4)*pitch/6.28318+.012*sin(3.*a+.6)*(1.-aPos.y*.65);
        float dy=pitch*(fract((aPos.y-strand)/pitch+.5)-.5);
        float dr=length(aPos.xz)-.37*pow(max(0.,(.945-aPos.y)/.88),.85);
        vLamp=exp(-length(vec2(dy,dr*.55))*38.);
      }
      gl_Position=project(vPosition);
    }`;
  const meshFS = `precision mediump float;
    varying vec3 vNormal,vColor,vSurface,vPosition;
    varying float vLamp,vOpening;
    uniform sampler2D uNeedle;
    uniform float uGrowth;
    void main(){
      if(vOpening<.025) discard;
      if(vSurface.z>4.5){
        vec4 ink=texture2D(uNeedle,vSurface.xy);
        if(ink.a<.018) discard;
        gl_FragColor=ink;
        return;
      }
      vec3 n=normalize(vNormal);
      vec3 key=vec3(-.48,.72,.50);
      float facing=max(dot(n,key),0.);
      vec3 c;
      float alpha=1.;
      if(vSurface.z<.5){
        vec4 texel=texture2D(uNeedle,vSurface.xy);
        if(texel.a<.14) discard;
        alpha=smoothstep(.13,.65,texel.a);
        float r=max(.024,.37*pow(max(0.,(.945-vPosition.y)/.88),.85));
        float outer=clamp(length(vPosition.xz)/r,0.,1.);
        float moon=max(dot(normalize(vPosition.xz+vec2(.0001)),vec2(-.85,.52)),0.);
        float light=.09+.40*outer+.47*facing+.32*moon;
        c=vColor*(.18+1.02*texel.r)*light;
        c+=vec3(.05,.045,.02)*outer*outer;
        c+=vec3(.24,.17,.052)*vLamp*texel.r;
      }else{
        float spec=pow(max(dot(n,normalize(key+vec3(0.,0.,1.))),0.),52.);
        float rim=pow(1.-abs(n.z),3.);
        float sky=smoothstep(.18,.73,n.y);
        c=vColor*(.24+.67*facing+.25*sky);
        if(vSurface.z>1.5){
          vec3 refl=reflect(vec3(0.,0.,-1.),n);
          float strip=exp(-abs(refl.y-.12-.15*refl.x)*16.);
          float windowLight=smoothstep(.87,.995,dot(refl,normalize(vec3(-.56,.55,.66))));
          c+=vColor*(.44*strip+.12*rim)+vec3(1.,.94,.80)*(spec*.86+windowLight*.54);
        }
        if(vSurface.z>3.1 && vSurface.z<3.5) {
          float band=1.-smoothstep(.012,.044,abs(abs(n.y-.06)-.17));
          c=mix(c,vec3(.93,.71,.36)*(.49+.64*facing),band*.89);
        }
        if(vSurface.z>3.5) c+=vec3(.30,.17,.035)+.28*facing;
      }
      gl_FragColor=vec4(c,alpha*vOpening);
    }`;
  const lightVS = `attribute vec3 aPos,aColor;
    attribute vec2 aLight;
    uniform float uPixels;
    varying vec3 vColor;
    varying float vShow;
    ` + camera + `
    void main(){
      vec3 p=turn(aPos);
      gl_Position=project(p);
      gl_Position.z-=.003;
      gl_PointSize=max(2.,aLight.x*uPixels/gl_Position.w);
      vColor=aColor;
      vShow=opening(p)*(.78+.22*sin(uTime*1.7+aLight.y));
    }`;
  const lightFS = `precision mediump float;
    varying vec3 vColor; varying float vShow;
    void main(){
      vec2 xy=gl_PointCoord*2.-1.;
      float r=length(xy);
      float halo=exp(-r*4.4)*.64*(1.-smoothstep(.74,1.,r));
      float core=1.-smoothstep(.075,.245,r);
      float rays=(exp(-abs(xy.x)*58.)+exp(-abs(xy.y)*58.))*exp(-r*6.)*.19;
      float a=clamp((halo+core+rays)*vShow,0.,1.);
      gl_FragColor=vec4(mix(vColor,vec3(1.,.99,.92),core*.88)*a,a);
    }`;

  function program(vs, fs, data, fields) {
    const p = gl.createProgram();
    for (const [type,src] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader,src);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(p,shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p));
    const stride = fields.reduce((sum,[,n]) => sum+n,0);
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.STATIC_DRAW);
    const count = data.length/stride;
    data.length = 0;
    const attrs = fields.map(([name,n]) => [gl.getAttribLocation(p,name),n]);
    const uniforms = Object.fromEntries(['uScale','uGrowth','uTime','uTurn','uPixels'].map(name =>
      [name,gl.getUniformLocation(p,name)]));
    return function draw(mode, time, growth, yaw, pixels, geometry) {
      gl.useProgram(p);
      gl.bindBuffer(gl.ARRAY_BUFFER,geometry ? geometry.buffer : buffer);
      let offset = 0;
      for (const [location,n] of attrs) {
        gl.enableVertexAttribArray(location);
        gl.vertexAttribPointer(location,n,gl.FLOAT,false,stride*4,offset*4);
        offset+=n;
      }
      gl.uniform2f(uniforms.uScale,2/1.02,2/1.14);
      gl.uniform2f(uniforms.uTurn,Math.cos(yaw),Math.sin(yaw));
      gl.uniform1f(uniforms.uTime,time);
      gl.uniform1f(uniforms.uGrowth,growth);
      gl.uniform1f(uniforms.uPixels,pixels);
      gl.drawArrays(mode,0,geometry ? 6 : count);
      for (const [location] of attrs) gl.disableVertexAttribArray(location);
    };
  }
  const needles = needleTexture();
  const mesh = program(meshVS,meshFS,vertices,[['aPos',3],['aNormal',3],['aColor',3],['aSurface',3]]);
  const lamps = program(lightVS,lightFS,lights,[['aPos',3],['aColor',3],['aLight',2]]);
  gl.enable(gl.DEPTH_TEST);
  gl.clearColor(0,0,0,0);
  surface.id = 'fir';
  surface.setAttribute('aria-hidden','true');
  function resize(layout,dpr) {
    const h = layout.treeH;
    const w = h*1.02*layout.treeXScale;
    const pixels = h*dpr;
    const width = Math.ceil(w*dpr), height = Math.ceil(pixels*1.14);
    if (surface.width!==width || surface.height!==height) {
      surface.width=width; surface.height=height;
      gl.viewport(0,0,width,height);
    }
    surface.style.left = (layout.cx-w/2)+'px';
    surface.style.top = (layout.baseY-h*1.07)+'px';
    surface.style.width = w+'px';
    surface.style.height = (h*1.14)+'px';
  }
  const pendants = new Map();
  function uploadPendant(charm) {
    const data = [];
    for (const [u,v] of [[0,0],[0,1],[1,1],[0,0],[1,1],[1,0]]) {
      data.push(...charm.anchor, charm.size,0,0, 1,1,1, u,v,5);
    }
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.STATIC_DRAW);
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D,texture);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,charm.tile);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.generateMipmap(gl.TEXTURE_2D);
    const geometry = { buffer, texture };
    pendants.set(charm,geometry);
    return geometry;
  }

  function releasePendant(charm) {
    const geometry = pendants.get(charm);
    if (!geometry) return;
    gl.deleteBuffer(geometry.buffer);
    gl.deleteTexture(geometry.texture);
    pendants.delete(charm);
  }

  const yawAt = (time,pointerX) => time*.078 + pointerX*.20;
  function draw(time,growth,pointerX,charms) {
    if (gl.isContextLost()) return false;
    const pixels = surface.height/1.14;
    const yaw = yawAt(time,pointerX);
    gl.depthMask(true);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    mesh(gl.TRIANGLES,time,growth,yaw,pixels);
    gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    gl.depthMask(false);
    gl.enable(gl.BLEND);
    if (charms && charms.length) {
      gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
      for (const charm of charms) {
        const geometry = pendants.get(charm) || uploadPendant(charm);
        gl.bindTexture(gl.TEXTURE_2D,geometry.texture);
        mesh(gl.TRIANGLES,time,growth,yaw,pixels,geometry);
      }
      gl.bindTexture(gl.TEXTURE_2D,needles);
    }
    gl.blendFuncSeparate(gl.ONE,gl.ONE,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    lamps(gl.POINTS,time,growth,yaw,pixels);
    gl.disable(gl.BLEND);
    return true;
  }
  return { surface, resize, draw, hangers, yawAt, releasePendant };
};
