/* Lightweight, dependency-free WebGL digital office for Unicom 天枢. */
(() => {
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
  const smoothStep = (n) => { const t=clamp(n,0,1); return t*t*(3-2*t); };
  const hex = (value) => [1, 3, 5].map((i) => parseInt(value.slice(i, i + 2), 16) / 255);
  const norm = (v) => { const length = Math.hypot(...v) || 1; return v.map((n) => n / length); };
  const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
  const dot = (a, b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  const identity = () => new Float32Array([1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]);
  function multiply(a, b) {
    const out = new Float32Array(16);
    for (let col=0; col<4; col++) for (let row=0; row<4; row++)
      out[col*4+row] = a[row]*b[col*4] + a[4+row]*b[col*4+1] + a[8+row]*b[col*4+2] + a[12+row]*b[col*4+3];
    return out;
  }
  const translate = (x,y,z) => { const m=identity(); m[12]=x;m[13]=y;m[14]=z;return m; };
  const scale = (x,y,z) => { const m=identity();m[0]=x;m[5]=y;m[10]=z;return m; };
  const rotateY = (a) => { const c=Math.cos(a),s=Math.sin(a);return new Float32Array([c,0,-s,0, 0,1,0,0, s,0,c,0, 0,0,0,1]); };
  const rotateZ = (a) => { const c=Math.cos(a),s=Math.sin(a);return new Float32Array([c,s,0,0, -s,c,0,0, 0,0,1,0, 0,0,0,1]); };
  const rotateX = (a) => { const c=Math.cos(a),s=Math.sin(a);return new Float32Array([1,0,0,0, 0,c,s,0, 0,-s,c,0, 0,0,0,1]); };
  function perspective(fovy, aspect, near, far) {
    const f=1/Math.tan(fovy/2), nf=1/(near-far), out=new Float32Array(16);
    out[0]=f/aspect;out[5]=f;out[10]=(far+near)*nf;out[11]=-1;out[14]=2*far*near*nf;return out;
  }
  function lookAt(eye, center, up) {
    const z=norm([eye[0]-center[0],eye[1]-center[1],eye[2]-center[2]]), x=norm(cross(up,z)), y=cross(z,x);
    return new Float32Array([x[0],y[0],z[0],0, x[1],y[1],z[1],0, x[2],y[2],z[2],0, -dot(x,eye),-dot(y,eye),-dot(z,eye),1]);
  }
  function cubeData() {
    const p=[],n=[];
    const faces=[
      [[0,0,1],[[-.5,-.5,.5],[.5,-.5,.5],[.5,.5,.5],[-.5,.5,.5]]],
      [[0,0,-1],[[.5,-.5,-.5],[-.5,-.5,-.5],[-.5,.5,-.5],[.5,.5,-.5]]],
      [[1,0,0],[[.5,-.5,.5],[.5,-.5,-.5],[.5,.5,-.5],[.5,.5,.5]]],
      [[-1,0,0],[[-.5,-.5,-.5],[-.5,-.5,.5],[-.5,.5,.5],[-.5,.5,-.5]]],
      [[0,1,0],[[-.5,.5,.5],[.5,.5,.5],[.5,.5,-.5],[-.5,.5,-.5]]],
      [[0,-1,0],[[-.5,-.5,-.5],[.5,-.5,-.5],[.5,-.5,.5],[-.5,-.5,.5]]]
    ];
    for(const [normal,v] of faces) for(const i of [0,1,2,0,2,3]) { p.push(...v[i]);n.push(...normal); }
    return {p:new Float32Array(p),n:new Float32Array(n)};
  }
  function roundedCubeData(divisions=6,radius=.105) {
    const p=[],n=[],faces=[[2,0,1,1],[2,0,1,-1],[0,2,1,1],[0,2,1,-1],[1,0,2,1],[1,0,2,-1]];
    const pointOnFace=(axis,uAxis,vAxis,sign,u,v)=>{const point=[0,0,0];point[axis]=sign*.5;point[uAxis]=u;point[vAxis]=v;return point;};
    for(const [axis,uAxis,vAxis,sign] of faces){
      for(let row=0;row<divisions;row++)for(let col=0;col<divisions;col++){
        const u0=-.5+col/divisions,u1=-.5+(col+1)/divisions,v0=-.5+row/divisions,v1=-.5+(row+1)/divisions;
        const raw=[pointOnFace(axis,uAxis,vAxis,sign,u0,v0),pointOnFace(axis,uAxis,vAxis,sign,u1,v0),pointOnFace(axis,uAxis,vAxis,sign,u1,v1),pointOnFace(axis,uAxis,vAxis,sign,u0,v1)];
        for(const i of [0,1,2,0,2,3]){
          const corner=raw[i].map((value)=>clamp(value,-.5+radius,.5-radius)),delta=raw[i].map((value,index)=>value-corner[index]),length=Math.hypot(...delta);
          const normal=length>.0001?delta.map((value)=>value/length):raw[i].map((_,index)=>index===axis?sign:0);
          const vertex=corner.map((value,index)=>value+normal[index]*radius);
          p.push(...vertex);n.push(...normal);
        }
      }
    }
    return {p:new Float32Array(p),n:new Float32Array(n)};
  }
  function sphereData(rows=28, cols=36) {
    const p=[],n=[];
    for(let r=0;r<rows;r++) for(let c=0;c<cols;c++) {
      const a0=Math.PI*r/rows,a1=Math.PI*(r+1)/rows,b0=2*Math.PI*c/cols,b1=2*Math.PI*(c+1)/cols;
      const point=(a,b)=>[Math.sin(a)*Math.cos(b),Math.cos(a),Math.sin(a)*Math.sin(b)];
      const v=[point(a0,b0),point(a1,b0),point(a1,b1),point(a0,b1)];
      for(const i of [0,1,2,0,2,3]) {p.push(...v[i]);n.push(...v[i]);}
    }
    return {p:new Float32Array(p),n:new Float32Array(n)};
  }
  function cylinderData(segments=28) {
    const p=[],n=[];
    for(let i=0;i<segments;i++) {
      const a=i/segments*Math.PI*2,b=(i+1)/segments*Math.PI*2;
      const v=[ [Math.cos(a)*.5,-.5,Math.sin(a)*.5],[Math.cos(b)*.5,-.5,Math.sin(b)*.5],[Math.cos(b)*.5,.5,Math.sin(b)*.5],[Math.cos(a)*.5,.5,Math.sin(a)*.5] ];
      const nn=[[Math.cos(a),0,Math.sin(a)],[Math.cos(b),0,Math.sin(b)],[Math.cos(b),0,Math.sin(b)],[Math.cos(a),0,Math.sin(a)]];
      for(const i2 of [0,1,2,0,2,3]) {p.push(...v[i2]);n.push(...nn[i2]);}
      for(const [center,first,second,normal] of [[ [0,-.5,0],v[1],v[0],[0,-1,0] ],[[0,.5,0],v[3],v[2],[0,1,0]]]) for(const q of [center,first,second]) {p.push(...q);n.push(...normal);}
    }
    return {p:new Float32Array(p),n:new Float32Array(n)};
  }
  function ringData(segments=96,inner=.485,outer=.5) {
    const p=[],n=[];
    for(let i=0;i<segments;i++){
      const a=i/segments*Math.PI*2,b=(i+1)/segments*Math.PI*2;
      const point=(angle,radius)=>[Math.cos(angle)*radius,0,Math.sin(angle)*radius];
      const vertices=[point(a,outer),point(b,outer),point(b,inner),point(a,outer),point(b,inner),point(a,inner)];
      for(const vertex of vertices){p.push(...vertex);n.push(0,1,0);}
    }
    return {p:new Float32Array(p),n:new Float32Array(n)};
  }

  const CAMERA_DEFAULT_DISTANCE=26.5,CAMERA_MIN_DISTANCE=22,CAMERA_MAX_DISTANCE=31,CAMERA_ZOOM_STEP=1.15;
  const camera={yaw:.58,pitch:.8,distance:CAMERA_DEFAULT_DISTANCE, view:'angled'};
  let active=null;
  const roomSlots=[[-7.4,-4.1],[0,-4.1],[7.4,-4.1],[-7.4,4.1],[0,4.1],[7.4,4.1]];
  const deskSlots=[[-1.55,-1.25],[1.55,-1.25],[-1.55,1.05],[1.55,1.05]];
  const darkPalette={clear:'#122435',ground:'#203244',groundGrid:'#385166',wall:'#536d80',wallBack:'#40596c',floor:['#e8e2d5','#e5deea','#dce9ec','#dce9df','#dfe7ef','#e6e0ef'],desk:'#8198aa',deskTop:'#d6c6a9',screen:'#63d0e7',gold:'#f0c967',ink:'#193044',glass:'#79d9eb'};
  const lightPalette={clear:'#e5f4fa',ground:'#e7f2f7',groundGrid:'#bfd3df',wall:'#93aab9',wallBack:'#c2d2db',floor:['#f5f0e2','#f1e9f3','#e5f2f4','#e8f2e8','#e8eef5','#efebf5'],desk:'#91a9b9',deskTop:'#f5e4c9',screen:'#53b9d8',gold:'#d6a838',ink:'#17364b',glass:'#72c5dd'};
  const accentHex=['#e9bd5c','#d87eb7','#ee8469','#49c199','#5ba8e8','#a580e0'];
  const robotShellColors={light:['#e3edf2','#dce9ec','#e8e4f0','#dce8f1','#e7e8df','#f0e2d3'],dark:['#8096a7','#7595a2','#9a8da8','#688ba0','#8c9c83','#ad8a72']};

  function shader(gl,type,source){const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(s)||'shader compile failed');return s;}
  function makeProgram(gl){
    const vs=shader(gl,gl.VERTEX_SHADER,`attribute vec3 aPosition;attribute vec3 aNormal;uniform mat4 uMVP;uniform mat4 uModel;varying vec3 vNormal;varying vec3 vWorldPosition;void main(){vec4 world=uModel*vec4(aPosition,1.0);gl_Position=uMVP*vec4(aPosition,1.0);vNormal=normalize(mat3(uModel)*aNormal);vWorldPosition=world.xyz;}`);
    const fs=shader(gl,gl.FRAGMENT_SHADER,`precision mediump float;uniform vec3 uColor;uniform vec3 uLight;uniform vec3 uEye;uniform float uMaterial;varying vec3 vNormal;varying vec3 vWorldPosition;void main(){vec3 n=normalize(vNormal);vec3 l=normalize(uLight);vec3 v=normalize(uEye-vWorldPosition);float diffuse=max(dot(n,l),0.0);float fill=max(dot(n,normalize(vec3(0.48,0.32,-0.82))),0.0);vec3 base=uColor;float gloss=20.0;float specular=0.14;if(uMaterial>0.5&&uMaterial<1.5){float grain=sin(vWorldPosition.x*34.0+sin(vWorldPosition.z*5.0)*2.4)*0.035+sin(vWorldPosition.x*81.0)*0.012;base*=0.96+grain;gloss=28.0;specular=0.22;}else if(uMaterial>1.5&&uMaterial<2.5){base=mix(base,vec3(0.76,0.9,1.0),0.12);gloss=72.0;specular=0.78;}else if(uMaterial>2.5&&uMaterial<3.5){gloss=38.0;specular=0.72;}else if(uMaterial>3.5&&uMaterial<4.5){base*=1.28;specular=0.05;}else if(uMaterial>4.5&&uMaterial<5.5){float seam=step(0.045,mod(vWorldPosition.z*1.25+floor(vWorldPosition.x*1.4)*0.47,1.0));float grain=sin(vWorldPosition.x*31.0+sin(vWorldPosition.z*4.0))*0.035;base*=0.82+0.15*seam+grain;gloss=18.0;specular=0.12;}else if(uMaterial>5.5&&uMaterial<6.5){float brush=sin(vWorldPosition.y*190.0+vWorldPosition.x*7.0)*0.018+sin(vWorldPosition.y*58.0)*0.012;base*=0.92+brush;gloss=58.0;specular=0.6;}else if(uMaterial>6.5){float ceramic=sin(vWorldPosition.x*74.0+vWorldPosition.z*31.0)*0.009;base*=0.98+ceramic;gloss=34.0;specular=0.28;}float highlight=pow(max(dot(reflect(-l,n),v),0.0),gloss)*specular;float rim=pow(1.0-max(dot(n,v),0.0),3.0)*0.075;vec3 color=base*(0.3+0.56*diffuse+0.22*fill)+vec3(highlight+rim);color=pow(max(color,vec3(0.0)),vec3(0.94));gl_FragColor=vec4(color,1.0);}`);
    const program=gl.createProgram();gl.attachShader(program,vs);gl.attachShader(program,fs);gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(program)||'program link failed');return program;
  }
  function makeRoomLabelProgram(gl){
    const vs=shader(gl,gl.VERTEX_SHADER,`attribute vec3 aPosition;attribute vec2 aUv;uniform mat4 uMVP;varying vec2 vUv;void main(){gl_Position=uMVP*vec4(aPosition,1.0);vUv=aUv;}`);
    const fs=shader(gl,gl.FRAGMENT_SHADER,`precision mediump float;uniform sampler2D uTexture;varying vec2 vUv;void main(){vec4 color=texture2D(uTexture,vUv);if(color.a<0.035)discard;gl_FragColor=color;}`);
    const program=gl.createProgram();gl.attachShader(program,vs);gl.attachShader(program,fs);gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(program)||'room label shader link failed');return program;
  }
  function roomLabelCanvas(name,index,theme,accent,focus=''){
    const canvas=document.createElement('canvas');canvas.width=640;canvas.height=144;
    const context=canvas.getContext('2d');
    const light=theme==='light';
    context.clearRect(0,0,canvas.width,canvas.height);
    context.fillStyle=light?'rgba(246,249,250,.9)':'rgba(13,19,27,.88)';
    context.strokeStyle=light?'rgba(61,79,98,.3)':'rgba(218,229,240,.3)';context.lineWidth=3;
    context.beginPath();context.roundRect(8,8,624,128,22);context.fill();context.stroke();
    context.fillStyle=accent;context.beginPath();context.roundRect(22,28,8,88,4);context.fill();
    context.fillStyle=light?'#758493':'#9aa9b8';context.font='600 34px Manrope, "Noto Sans SC", sans-serif';context.textBaseline='middle';
    context.fillText(String(index+1).padStart(2,'0'),50,71);
    context.fillStyle=light?'#26384b':'#e5edf5';context.font='700 54px Manrope, "Noto Sans SC", sans-serif';
    context.fillText(name,104,78,focus?365:500);
    if(focus){
      context.fillStyle='#e7b94e';context.beginPath();context.roundRect(484,18,132,34,16);context.fill();
      context.fillStyle=light?'#17283a':'#111923';context.font='700 24px Manrope, "Noto Sans SC", sans-serif';context.textAlign='center';
      context.fillText('主需求 8',550,35);context.textAlign='left';
    }
    return canvas;
  }
  function bindMesh(gl,data){const position=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,position);gl.bufferData(gl.ARRAY_BUFFER,data.p,gl.STATIC_DRAW);const normal=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,normal);gl.bufferData(gl.ARRAY_BUFFER,data.n,gl.STATIC_DRAW);return {position,normal,count:data.p.length/3};}
  function modelAt(x,y,z,sx,sy,sz,ry=0,rz=0,rx=0){let m=translate(x,y,z);if(ry)m=multiply(m,rotateY(ry));if(rz)m=multiply(m,rotateZ(rz));if(rx)m=multiply(m,rotateX(rx));return multiply(m,scale(sx,sy,sz));}
  function mix(a,b,t){return a.map((n,i)=>n+(b[i]-n)*t);}
  function zoomBy(amount){camera.distance=clamp(camera.distance+amount,CAMERA_MIN_DISTANCE,CAMERA_MAX_DISTANCE);}
  function resetCamera(){camera.yaw=.58;camera.pitch=camera.view==='top'?1.39:.8;camera.distance=CAMERA_DEFAULT_DISTANCE;}

  function mount(canvas,overlay,workers,theme,view='angled',onSelect=()=>{},onHover=()=>{}){
    unmount();
    if(!canvas||!overlay)return;
    if(camera.view!==view){camera.view=view;camera.pitch=view==='top'?1.39:.8;}
    let gl;
    try { gl=canvas.getContext('webgl',{antialias:true,alpha:false,powerPreference:'low-power'})||canvas.getContext('experimental-webgl'); if(!gl)throw new Error('浏览器未启用 WebGL'); }
    catch(error){overlay.innerHTML=`<div class="scene-webgl-error">${error.message}。可以继续使用下方部门进度和员工动态。</div>`;return;}
    const palette=theme==='light'?lightPalette:darkPalette;
    let program,roomLabelProgram,meshes,raf=0,disposed=false,resizeObserver,dragState=null;
    try { program=makeProgram(gl);roomLabelProgram=makeRoomLabelProgram(gl);meshes={cube:bindMesh(gl,cubeData()),rounded:bindMesh(gl,roundedCubeData()),sphere:bindMesh(gl,sphereData()),cylinder:bindMesh(gl,cylinderData()),ring:bindMesh(gl,ringData())}; }
    catch(error){overlay.innerHTML=`<div class="scene-webgl-error">3D 场景初始化失败：${error.message}</div>`;return;}
    const loc={position:gl.getAttribLocation(program,'aPosition'),normal:gl.getAttribLocation(program,'aNormal'),mvp:gl.getUniformLocation(program,'uMVP'),model:gl.getUniformLocation(program,'uModel'),color:gl.getUniformLocation(program,'uColor'),light:gl.getUniformLocation(program,'uLight'),eye:gl.getUniformLocation(program,'uEye'),material:gl.getUniformLocation(program,'uMaterial')};
    const labelLoc={position:gl.getAttribLocation(roomLabelProgram,'aPosition'),uv:gl.getAttribLocation(roomLabelProgram,'aUv'),mvp:gl.getUniformLocation(roomLabelProgram,'uMVP'),texture:gl.getUniformLocation(roomLabelProgram,'uTexture')};
    const labelPositions=gl.createBuffer(),labelUvs=gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,labelPositions);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-.5,-.5,0,.5,-.5,0,.5,.5,0,-.5,-.5,0,.5,.5,0,-.5,.5,0]),gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER,labelUvs);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([0,1,1,1,1,0,0,1,1,0,0,0]),gl.STATIC_DRAW);
    const roomLabels=workers.map((worker,index)=>{const texture=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,texture);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,roomLabelCanvas(worker.zone,index,theme,accentHex[index%accentHex.length],worker.focus));gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);return texture;});
    gl.useProgram(program);gl.enable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE);gl.clearColor(...hex(palette.clear),1);gl.uniform3f(loc.light,-.35,.88,.42);
    function resize(){const rect=canvas.getBoundingClientRect(),dpr=Math.min(window.devicePixelRatio||1,2),w=Math.max(2,Math.floor(rect.width*dpr)),h=Math.max(2,Math.floor(rect.height*dpr));if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;gl.viewport(0,0,w,h);}}
    resizeObserver=new ResizeObserver(resize);resizeObserver.observe(canvas);resize();
    function draw(mesh,model,color,vp,material=0){gl.bindBuffer(gl.ARRAY_BUFFER,mesh.position);gl.enableVertexAttribArray(loc.position);gl.vertexAttribPointer(loc.position,3,gl.FLOAT,false,0,0);gl.bindBuffer(gl.ARRAY_BUFFER,mesh.normal);gl.enableVertexAttribArray(loc.normal);gl.vertexAttribPointer(loc.normal,3,gl.FLOAT,false,0,0);gl.uniformMatrix4fv(loc.model,false,model);gl.uniformMatrix4fv(loc.mvp,false,multiply(vp,model));gl.uniform3fv(loc.color,color);gl.uniform1f(loc.material,material);gl.drawArrays(gl.TRIANGLES,0,mesh.count);}
    const box=(vp,x,y,z,sx,sy,sz,color,ry=0,material=0)=>draw(meshes.cube,modelAt(x,y,z,sx,sy,sz,ry),Array.isArray(color)?color:hex(color),vp,material);
    const roundedBox=(vp,x,y,z,sx,sy,sz,color,material=0)=>draw(meshes.rounded,modelAt(x,y,z,sx,sy,sz),Array.isArray(color)?color:hex(color),vp,material);
    const ball=(vp,x,y,z,sx,sy,sz,color,material=0)=>draw(meshes.sphere,modelAt(x,y,z,sx,sy,sz),Array.isArray(color)?color:hex(color),vp,material);
    const cyl=(vp,x,y,z,sx,sy,sz,color,rz=0,material=3)=>draw(meshes.cylinder,modelAt(x,y,z,sx,sy,sz,0,rz),Array.isArray(color)?color:hex(color),vp,material);
    const ring=(vp,x,y,z,diameter,color,material=2)=>draw(meshes.ring,modelAt(x,y,z,diameter,1,diameter),Array.isArray(color)?color:hex(color),vp,material);
    function drawRoomLabels(vp){
      gl.useProgram(roomLabelProgram);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);
      gl.bindBuffer(gl.ARRAY_BUFFER,labelPositions);gl.enableVertexAttribArray(labelLoc.position);gl.vertexAttribPointer(labelLoc.position,3,gl.FLOAT,false,0,0);
      gl.bindBuffer(gl.ARRAY_BUFFER,labelUvs);gl.enableVertexAttribArray(labelLoc.uv);gl.vertexAttribPointer(labelLoc.uv,2,gl.FLOAT,false,0,0);
      gl.uniform1i(labelLoc.texture,0);gl.activeTexture(gl.TEXTURE0);
      rooms.forEach(({index,slot:[cx,cz]})=>{const frontZ=cz+(cz<0?3.12:-3.12);gl.bindTexture(gl.TEXTURE_2D,roomLabels[index]);gl.uniformMatrix4fv(labelLoc.mvp,false,multiply(vp,modelAt(cx,.505,frontZ,3.55,.8,1,0,0,-Math.PI/2)));gl.drawArrays(gl.TRIANGLES,0,6);});
      gl.depthMask(true);gl.disable(gl.BLEND);gl.useProgram(program);
    }
    function cameraMatrices(){const c=Math.cos(camera.pitch),eye=[Math.sin(camera.yaw)*camera.distance*c,Math.sin(camera.pitch)*camera.distance+2,Math.cos(camera.yaw)*camera.distance*c];const viewMat=lookAt(eye,[0,.3,0],[0,1,0]);const proj=perspective(Math.PI/4,canvas.width/canvas.height,.1,120);return {vp:multiply(proj,viewMat),eye};}
    function project(vp,x,y,z){const cx=vp[0]*x+vp[4]*y+vp[8]*z+vp[12],cy=vp[1]*x+vp[5]*y+vp[9]*z+vp[13],cw=vp[3]*x+vp[7]*y+vp[11]*z+vp[15];if(cw<=0)return null;return {x:(cx/cw*.5+.5)*canvas.clientWidth,y:(1-(cy/cw*.5+.5))*canvas.clientHeight};}
    const agentState=workers.map((worker,index)=>({worker,index,slot:roomSlots[index%roomSlots.length]}));
    const rooms=workers.map((worker,index)=>({worker,index,slot:roomSlots[index%roomSlots.length]}));
    let agentPositions=[];

    function drawWorld(time,vp,eye){
      gl.uniform3fv(loc.eye,eye);
      agentPositions=[];
      gl.clearColor(...hex(palette.clear),1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      // Soft city silhouette sits beyond the circular work platform.
      const skyline=[[-18.4,-18.3,1.8,4.8,1.1],[-15.1,-19.2,1.6,3.4,1.25],[-11.8,-18.8,2.1,5.7,1.35],[-8.1,-20.4,1.5,3.7,1.1],[-4.8,-19.6,1.9,4.4,1.3],[0,-21.5,2.6,6.1,1.4],[4.4,-20.2,1.8,4.1,1.2],[8.2,-19.1,2.2,5.2,1.35],[12.2,-20.1,1.6,3.8,1.2],[16.4,-18.7,2.1,5.5,1.3],[19.1,-20.4,1.5,4.2,1.1]];
      skyline.forEach(([x,z,w,h,d],i)=>{
        const building=theme==='light'?(i%2?'#c3d6e0':'#b8cbd7'):(i%2?'#263c4e':'#203448');
        roundedBox(vp,x,.05+h/2,z,w,h,d,building,6);
        roundedBox(vp,x,.05+h-.10,z+d*.52,w*.82,.10,.045,theme==='light'?'#d7e5eb':'#3b5d71',2);
        for(let row=0;row<Math.min(4,Math.floor(h/1.1));row++)box(vp,x,.35+row*.88,z+d*.51,w*.66,.075,.035,theme==='light'?'#9fc3d3':'#41687c',0,4);
      });
      for(let i=0;i<7;i++){
        const x=-16+i*5.2,z=-15.3-(i%2)*.6;
        cyl(vp,x,.70,z,.12,1.2,.12,theme==='light'?'#8b9b8c':'#526c67',0,1);
        ball(vp,x,.97,z,.68,.78,.62,theme==='light'?'#9ebca4':'#557c70',1);
        ball(vp,x-.30,1.12,z+.12,.42,.52,.40,theme==='light'?'#b4cbb0':'#688d78',1);
      }
      // A three-tier circular plinth replaces the old rectangular office block.
      cyl(vp,0,-.02,0,29.2,.60,29.2,theme==='light'?'#b9cfda':'#274256',0,6);
      cyl(vp,0,.245,0,28.5,.17,28.5,theme==='light'?'#eaf3f7':'#36566b',0,2);
      cyl(vp,0,.337,0,27.8,.12,27.8,theme==='light'?'#d2e3eb':'#27465a',0,6);
      cyl(vp,0,.392,0,27.15,.07,27.15,theme==='light'?'#f7fbfd':'#294052',0,1);
      ring(vp,0,.429,0,27.0,theme==='light'?'#a9c8d6':'#4c8495',2);
      ring(vp,0,.335,0,28.2,theme==='light'?'#82afc2':'#397186',2);
      ring(vp,0,.267,0,28.8,theme==='light'?'#f8fcfd':'#658092',3);
      const gridRadius=12.4,gridY=.43;
      for(let z=-12;z<=12;z+=2){const half=Math.sqrt(Math.max(0,gridRadius*gridRadius-z*z));roundedBox(vp,0,gridY,z,half*2,.012,.018,palette.groundGrid,1);}
      for(let x=-12;x<=12;x+=2){const half=Math.sqrt(Math.max(0,gridRadius*gridRadius-x*x));roundedBox(vp,x,gridY,0,.018,.012,half*2,palette.groundGrid,1);}
      ring(vp,0,gridY+.012,0,24.8,theme==='light'?'#c0d5df':'#36566a',1);
      ring(vp,0,gridY+.013,0,18.3,theme==='light'?'#d1e0e7':'#2f4d61',1);
      // Fine blue and amber service paths connect each work pod to the shared dispatch hub.
      const cableY=.448;
      const cable=(x1,z1,x2,z2,color,width=.055)=>{
        if(Math.abs(x2-x1)>.01)roundedBox(vp,(x1+x2)/2,cableY,(z1+z2)/2,Math.abs(x2-x1),.024,width,color,4);
        else if(Math.abs(z2-z1)>.01)roundedBox(vp,x1,cableY,(z1+z2)/2,width,.024,Math.abs(z2-z1),color,4);
      };
      [-7.4,0,7.4].forEach((x)=>cable(0,0,x,0,theme==='light'?'#58a8c9':'#43b9d1',.055));
      rooms.forEach(({index,slot:[cx,cz]})=>{
        const frontZ=cz+(cz<0?3.12:-3.12);
        cable(cx,0,cx,frontZ,accentHex[index%accentHex.length],.05);
        const pulse=(time*1.6+index*.17)%1;
        ball(vp,cx,.50,frontZ+(0-frontZ)*pulse,.075,.045,.075,theme==='light'?'#fff6d5':'#f6d47b',4);
      });
      // Six open work pods share a continuous floor and a central interaction aisle.
      rooms.forEach(({worker,index,slot:[cx,cz]})=>{
        const accent=accentHex[index%accentHex.length],floor=palette.floor[index%palette.floor.length];
        roundedBox(vp,cx,.435,cz,6.86,.07,5.92,floor,1);
        roundedBox(vp,cx,.475,cz,6.66,.018,5.72,theme==='light'?'#f9fcfd':'#e8e2d5',1);
        const outerZ=cz+(cz<0?-2.72:2.72),frontZ=cz+(cz<0?3.12:-3.12);
        roundedBox(vp,cx,.489,outerZ,5.95,.022,.07,accent,4);
        roundedBox(vp,cx,.481,frontZ,2.8,.018,.04,accent,4);
        for(const side of [-1,1])roundedBox(vp,cx+side*3.22,.477,cz,.055,.018,4.85,theme==='light'?'#d1e1e9':'#b6c8d4',2);
        for(const [dx,dz] of deskSlots){
          const dxp=cx+dx,dzp=cz+dz;
          roundedBox(vp,dxp,.67,dzp,1.22,.13,.7,palette.deskTop,1);
          box(vp,dxp-.48,.42,dzp-.22,.08,.48,.08,palette.desk,0,3);
          box(vp,dxp+.48,.42,dzp+.22,.08,.48,.08,palette.desk,0,3);
          box(vp,dxp+.48,.42,dzp-.22,.08,.48,.08,palette.desk,0,3);
          box(vp,dxp-.48,.42,dzp+.22,.08,.48,.08,palette.desk,0,3);
          roundedBox(vp,dxp,.79,dzp+.30,.88,.12,.08,palette.desk,1);
          roundedBox(vp,dxp,.92,dzp-.24,.58,.48,.09,palette.ink,3);
          roundedBox(vp,dxp,.94,dzp-.18,.46,.34,.026,palette.screen,4);
          box(vp,dxp,.72,dzp-.19,.06,.12,.06,palette.desk,0,3);
          roundedBox(vp,dxp,.75,dzp-.34,.42,.04,.22,palette.ink,3);
          roundedBox(vp,dxp,.746,dzp-.34,.31,.008,.15,theme==='light'?'#b8c5d0':'#526273',2);
          // A padded desk mat, keyboard rows and a ceramic cup add readable scale details.
          roundedBox(vp,dxp-.04,.704,dzp-.34,.62,.018,.25,theme==='light'?'#8597a8':'#394858',1);
          for(let key=0;key<4;key++)box(vp,dxp-.22+key*.12,.718,dzp-.34,.055,.012,.026,theme==='light'?'#e4e9ed':'#a9b5c0',0,2);
          cyl(vp,dxp+.43,.75,dzp+.22,.07,.15,.07,theme==='light'?'#f4f6f7':'#d7e4ea',0,2);
          cyl(vp,dxp-.46,.76,dzp-.22,.07,.1,.07,theme==='light'?'#f7f1e8':'#d8c29a',0,1);
          cyl(vp,dxp-.46,.815,dzp-.22,.052,.018,.052,theme==='light'?'#8f634d':'#7b5647',0,1);
          // A cushioned chair, tablet stand and a small plant make each desk read as a finished station.
          cyl(vp,dxp,.34,dzp-.91,.18,.08,.18,palette.ink,0,3);
          cyl(vp,dxp,.25,dzp-.91,.035,.16,.035,palette.desk,0,3);
          roundedBox(vp,dxp,.49,dzp-.93,.52,.12,.48,theme==='light'?'#7692a2':'#36566c');
          roundedBox(vp,dxp,.78,dzp-1.16,.52,.46,.11,theme==='light'?'#587889':'#28475c');
          roundedBox(vp,dxp,.73,dzp-1.095,.36,.16,.025,accent,4);
        }
        // Small potted plant and a lamp make the office read as a working space.
        cyl(vp,cx+2.72,.47,cz+2.25,.34,.42,.34,theme==='light'?'#a77a57':'#665242',0,1);
        cyl(vp,cx+2.72,.70,cz+2.25,.38,.055,.38,theme==='light'?'#d3a779':'#95704f',0,1);
        ball(vp,cx+2.72,.91,cz+2.25,.26,.38,.26,theme==='light'?'#46885b':'#286642');
        ball(vp,cx+2.48,1.05,cz+2.25,.17,.34,.17,theme==='light'?'#61aa70':'#378750');
        ball(vp,cx+2.93,1.06,cz+2.22,.17,.32,.17,theme==='light'?'#77b875':'#4a9b5b');
        ball(vp,cx+2.72,1.18,cz+2.4,.15,.3,.15,theme==='light'?'#85c47f':'#5caf69');
        cyl(vp,cx-2.76,.78,cz-2.6,.06,.82,.06,accent);
        ball(vp,cx-2.76,1.2,cz-2.6,.19,.16,.19,theme==='light'?'#fff5ce':'#f3d37b',4);
        ball(vp,cx-2.76,1.2,cz-2.6,.28,.23,.28,theme==='light'?'#fff0c0':'#f3d37b',4);
        // Each work zone gets a small physical cue for its business, using the active theme palette.
        if(index===0){
          const x=cx-2.84,z=cz+.78;
          roundedBox(vp,x,.84,z,.48,.92,.50,palette.desk,6);
          roundedBox(vp,x,1.04,z+.255,.36,.40,.045,palette.ink,3);
          roundedBox(vp,x,1.04,z+.283,.29,.31,.018,palette.screen,4);
          box(vp,x,.48,z+.08,.34,.045,.30,accent,0,4);
        }else if(index===1){
          const x=cx+2.84,z=cz+.72;
          roundedBox(vp,x,1.04,z,.52,1.18,.66,theme==='light'?'#aab8c5':'#202b38',6);
          roundedBox(vp,x,1.04,z+.345,.43,1.06,.035,palette.ink,3);
          for(let row=0;row<5;row++){
            roundedBox(vp,x,.63+row*.19,z+.37,.32,.105,.025,theme==='light'?'#d7e0e8':'#354351',3);
            for(let led=0;led<3;led++)ball(vp,x-.115+led*.11,.63+row*.19,z+.393,.022,.022,.018,led===0?accent:(theme==='light'?'#60a8c7':'#4ecba2'),4);
          }
        }else if(index===2){
          const x=cx-2.84,z=cz+.82;
          roundedBox(vp,x,.54,z,.60,.13,.48,palette.deskTop,1);
          cyl(vp,x,.77,z,.035,.34,.035,palette.desk,0,6);
          ball(vp,x,.96,z,.095,.075,.095,accent,3);
          roundedBox(vp,x,.60,z+.22,.24,.055,.14,palette.ink,3);
        }else if(index===3){
          const x=cx-2.84,z=cz+.74;
          roundedBox(vp,x,1.08,z,.085,.88,.86,palette.ink,3);
          for(let bar=0;bar<4;bar++)roundedBox(vp,x+.055, .83+bar*.12,z-.24+bar*.13,.035,.12,.12,accentHex[(index+bar)%accentHex.length],4);
          box(vp,x+.055,.65,z+.19,.035,.035,.50,palette.screen,0,2);
        }else if(index===4){
          const x=cx+2.84,z=cz+.78;
          roundedBox(vp,x,.99,z,.52,1.08,.72,theme==='light'?'#c6ad8c':'#604d3b',1);
          for(let shelf=0;shelf<3;shelf++)box(vp,x,.62+shelf*.34,z+.38,.50,.045,.74,palette.deskTop,0,1);
          const bookColors=[accent,'#4e8c9f','#ba765f','#718f6a','#b79a5c'];
          for(let book=0;book<5;book++){
            const row=book%3,y=.73+row*.34,bx=x-.17+Math.floor(book/3)*.28;
            roundedBox(vp,bx,y,z+.30,.09,.22,.24,bookColors[book],1);
          }
        }else{
          const x=cx+2.84,z=cz+.82;
          roundedBox(vp,x,.59,z,.88,.13,.72,palette.deskTop,1);
          for(const [dx,dz] of [[-.26,-.16],[0,.12],[.25,-.13]])cyl(vp,x+dx,.40,z+dz,.045,.36,.045,palette.desk,0,6);
          ball(vp,x-.18,.83,z-.09,.105,.105,.105,accent,3);
          ball(vp,x+.08,.94,z+.12,.13,.13,.13,palette.screen,4);
          ball(vp,x+.27,.83,z-.12,.09,.09,.09,theme==='light'?'#d7a632':'#e9bd5c',4);
          cyl(vp,x-.04,.88,z+.01,.025,.28,.025,accent,0,3);
          cyl(vp,x+.17,.86,z-.01,.025,.25,.025,accent,0,3);
        }
      });
      // Central dispatch desk with a raised, readable operations screen.
      roundedBox(vp,0,.55,0,4.55,.18,1.58,theme==='light'?'#d9e7ed':'#547084',6);
      roundedBox(vp,0,.66,0,4.26,.08,1.34,theme==='light'?'#f8fbfc':'#314c60',2);
      for(const x of [-1.82,1.82])roundedBox(vp,x,.34,0,.18,.28,.96,theme==='light'?'#819baa':'#4b667a',6);
      roundedBox(vp,0,2.78,-.34,5.72,2.82,.38,theme==='light'?'#aabdc8':'#3b5a70',6);
      roundedBox(vp,0,2.78,-.12,5.38,2.48,.10,palette.ink,3);
      roundedBox(vp,0,3.89,-.061,4.86,.035,.025,theme==='light'?'#4fb8d8':'#63d4e5',4);
      roundedBox(vp,-1.58,3.53,-.061,1.15,.10,.03,theme==='light'?'#73c8df':'#65d8e6',4);
      roundedBox(vp,-1.58,3.30,-.061,.78,.055,.025,theme==='light'?'#809eaf':'#6d899d',4);
      for(let bar=0;bar<6;bar++)roundedBox(vp,-1.52+bar*.25,2.35+(bar%3)*.10,-.061,.13,.42+(bar%3)*.14,.045,bar%2?palette.screen:palette.gold,4);
      for(const x of [.30,.66,1.02,1.38])roundedBox(vp,x,2.36,-.061,.20,.055,.03,theme==='light'?'#7693a5':'#6c8ba0',4);
      for(const y of [2.67,2.95,3.23])roundedBox(vp,1.23,y,-.061,.64,.055,.03,theme==='light'?'#91a7b5':'#718da0',4);
      for(const x of [-2.26,2.26])roundedBox(vp,x,1.42,-.34,.16,1.14,.20,theme==='light'?'#92a9b5':'#426176',6);
      ring(vp,0,.49,0,3.9,theme==='light'?'#91c7d8':'#45bad0',2);
      for(const [x,z] of [[-1.58,-.38],[1.58,-.38],[-1.58,.38],[1.58,.38]])cyl(vp,x,.465,z,.10,.055,.10,theme==='light'?'#f5f9fb':'#7390a0',0,2);
      // Robots work at their stations by default. One department at a time sends its lead
      // and child agent to the shared aisle for a visible handoff, then both return to work.
      function drawDeskRobot(px,pz,index,deskIndex,unit,worker,lead,pose={}){
        const {stand=0,walking=false,coordination=false,yaw=0,motionKey='work',motionText=''}=pose;
        const phase=index*1.7+deskIndex*1.25,cycle=time*5.2+phase;
        const activity=lead&&worker.status==='待确认' ? .65 : 1;
        const bob=Math.sin(cycle)*(walking ? .045 : .025)*activity;
        const reach=coordination ? .42 : walking ? .30 : .20;
        const leftReach=Math.sin(time*8+phase)*reach*activity,rightReach=Math.sin(time*8+phase+Math.PI)*reach*activity;
        const serial=index*4+deskIndex,headStyle=lead?index:serial%6,bodyStyle=lead?index%4:Math.floor(serial/6)%4,sensorStyle=lead?(index+1)%4:(serial*3+1)%4;
        const pulse=.075;
        const accent=hex(accentHex[index%accentHex.length]);
        const shells=theme==='light'?robotShellColors.light:robotShellColors.dark;
        const shell=shells[index%shells.length],shellMaterial=serial%3===0?6:serial%3===1?7:3,joint=theme==='light'?'#53697a':'#2e465a',visor=theme==='light'?'#17324a':'#081522';
        const status=lead?worker.status:'工作中',statusGlow=status==='待确认'?'#f4bd58':status==='已完成'?'#55df9d':'#74e3c2';
        const floorY=.45,baseY=.19,vertical=(y)=>floorY+(y-baseY)*unit;
        const cos=Math.cos(yaw),sin=Math.sin(yaw),worldPoint=(x,z)=>[px+(x*cos+z*sin)*unit,pz+(-x*sin+z*cos)*unit];
        const part=(mesh,x,y,z,sx,sySize,sz,color,material=0,rz=0,rx=0)=>{const [wx,wz]=worldPoint(x,z);const model=modelAt(wx,vertical(y),wz,sx*unit,sySize*unit,sz*unit,yaw,rz,rx);draw(mesh,model,Array.isArray(color)?color:hex(color),vp,material);};
        const partBall=(x,y,z,sx,sySize,sz,color,material=0)=>part(meshes.sphere,x,y,z,sx,sySize,sz,color,material);
        const partCyl=(x,y,z,sx,sySize,sz,color,rz=0,material=3,rx=0)=>part(meshes.cylinder,x,y,z,sx,sySize,sz,color,material,rz,rx);
        const partRound=(x,y,z,sx,sySize,sz,color,material=0)=>part(meshes.rounded,x,y,z,sx,sySize,sz,color,material);
        const bodyY=.77+stand*.17,shoulderY=.94+stand*.14+bob,headY=1.32+stand*.19;
        const hipY=.62+stand*.14,kneeY=.43+stand*.10,legAngle=(1-stand)*Math.PI*.48;
        const gait=walking?time*10+phase:0;
        for(const side of [-1,1]){
          const stride=walking?Math.sin(gait+(side<0?0:Math.PI))*.18:0;
          const lift=walking?Math.max(0,Math.cos(gait+(side<0?0:Math.PI)))*.095:0;
          const kneeZ=.32*(1-stand),footZ=.37*(1-stand)+.055*stand+stride;
          partCyl(side*.15,(hipY+kneeY+lift*.35)/2,kneeZ/2,.095,Math.max(.14,hipY-kneeY+lift*.35),.095,joint,0,3,legAngle);
          partBall(side*.15,kneeY+lift*.35,kneeZ,.105,.10,.105,accent,3);
          partCyl(side*.15,(kneeY+lift*.35+.22)/2,kneeZ*.55,.075,Math.max(.12,kneeY+lift*.35-.22),.075,shell,0,3,walking?stride*.35:0);
          partBall(side*.15,.22+lift,footZ,.12,.07,.19,theme==='light'?'#607789':'#263b4a',3);
        }
        partBall(0,.19,0,.36,.065,.24,theme==='light'?'#8a9ba8':'#101923');
        if(bodyStyle===0)partBall(0,bodyY,0,.38,.47,.32,accent,3);
        else if(bodyStyle===1)partRound(0,bodyY,0,.39,.46,.32,accent,3);
        else if(bodyStyle===2)partCyl(0,bodyY,0,.34,.47,.31,accent,0,3);
        else partBall(0,bodyY,0,.43,.39,.34,accent,3);
        partBall(0,bodyY+.02,.20,.25,.22,.07,theme==='light'?'#dce7ed':'#263b4d',3);
        partRound(0,bodyY+.03,.276,.23,.14,.045,visor,3);
        partRound(0,bodyY+.03,.303,.12,.028,.014,accent,4);
        partBall(0,bodyY+.02,.267,.045,.045,.025,statusGlow,4);
        if(bodyStyle===1){
          partRound(-.27,bodyY+.08,.08,.14,.20,.28,shell,shellMaterial);partRound(.27,bodyY+.08,.08,.14,.20,.28,shell,shellMaterial);
        }else if(bodyStyle===2){
          partCyl(0,bodyY+.25,0,.35,.07,.33,joint,0,3);partRound(0,bodyY-.23,.10,.29,.09,.26,shell,shellMaterial);
          partRound(0,bodyY,-.22,.28,.34,.12,joint,3);
        }else if(bodyStyle===3){
          partBall(-.29,bodyY-.18,.02,.12,.19,.15,shell,shellMaterial);partBall(.29,bodyY-.18,.02,.12,.19,.15,shell,shellMaterial);
          partRound(0,bodyY+.20,.23,.22,.08,.07,theme==='light'?'#f7fafb':'#dce7ed',2);
        }
        partBall(-.33,shoulderY,0,.15,.16,.15,shell,shellMaterial);
        partBall(.33,shoulderY,0,.15,.16,.15,shell,shellMaterial);
        partCyl(-.37+leftReach*.10,shoulderY-.15,.12+leftReach*.16,.095,.30,.095,shell,-leftReach*.65,shellMaterial);
        partCyl(.37+rightReach*.10,shoulderY-.15,.12+rightReach*.16,.095,.30,.095,shell,-rightReach*.65,shellMaterial);
        partCyl(-.39+leftReach*.15,shoulderY-.29,.25,.104,.065,.104,accent,-leftReach*.65,3);
        partCyl(.39+rightReach*.15,shoulderY-.29,.25,.104,.065,.104,accent,-rightReach*.65,3);
        partBall(-.39+leftReach*.15,shoulderY-.31+Math.abs(leftReach)*.04,.28+(coordination?.13:0),.11,.11,.12,joint,3);
        partBall(.39+rightReach*.15,shoulderY-.31+Math.abs(rightReach)*.04,.28+(coordination?.13:0),.11,.11,.12,joint,3);
        const headShapes=[
          [meshes.sphere,.34,.35,.32],[meshes.rounded,.33,.33,.32],[meshes.sphere,.40,.30,.30],
          [meshes.sphere,.29,.40,.29],[meshes.cylinder,.29,.32,.29],[meshes.rounded,.38,.29,.28]
        ],[headMesh,headW,headH,headD]=headShapes[headStyle];
        part(headMesh,0,headY,0,headW,headH,headD,shell,shellMaterial);
        if(headStyle===1||headStyle===5)partRound(0,headY+.01,.235,.28,.14,.065,visor,3);
        else if(headStyle===2)partRound(0,headY+.01,.235,.31,.12,.065,visor,3);
        else if(headStyle===4)partCyl(0,headY+.01,.235,.25,.16,.065,visor,0,3);
        else partBall(0,headY+.01,.235,.255,.17,.07,visor,3);
        if(headStyle===2){
          partBall(-.115,headY+.02,.29,.052,.06,.025,accent,4);partBall(.115,headY+.02,.29,.052,.06,.025,accent,4);
        }else{
          partBall(-.09,headY+.02,.29,.05,.052,.025,accent,4);partBall(.09,headY+.02,.29,.05,.052,.025,accent,4);
        }
        if(headStyle===0||headStyle===3){
          partBall(-.32,headY,0,.09,.13,.12,accent,3);partBall(.32,headY,0,.09,.13,.12,accent,3);
        }else if(headStyle===1){
          partRound(-.32,headY,0,.10,.19,.20,shell,3);partRound(.32,headY,0,.10,.19,.20,shell,3);
        }else{
          partBall(-.32,headY,0,.12,.09,.14,joint,3);partBall(.32,headY,0,.12,.09,.14,joint,3);
        }
        if(sensorStyle===0){
          partCyl(0,headY+.31,0,.035,.12,.035,accent,0,3);partBall(0,headY+.40,0,pulse,pulse,pulse,statusGlow,4);
        }else if(sensorStyle===1){
          for(const side of [-1,1]){partCyl(side*.13,headY+.29,0,.025,.085,.025,accent,0,3);partBall(side*.13,headY+.35,0,.055,.05,.055,statusGlow,4);}
        }else if(sensorStyle===2){
          partRound(0,headY+.27,0,.27,.07,.16,accent,3);partBall(-.17,headY+.28,0,.045,.045,.045,statusGlow,4);partBall(.17,headY+.28,0,.045,.045,.045,statusGlow,4);
        }else{
          partCyl(-.14,headY+.29,0,.025,.10,.025,accent,-.28,3);partCyl(.14,headY+.29,0,.025,.10,.025,accent,.28,3);
          partBall(0,headY+.36,0,.055,.055,.055,statusGlow,4);
        }
        partRound(0,bodyY+.21,.255,.12,.065,.025,theme==='light'?'#f7fafb':'#dce7ed',2);
        const pickPosition=project(vp,px,bodyY+.51,pz);
        if(pickPosition)agentPositions.push({id:worker.id,x:pickPosition.x,y:pickPosition.y});
        if(lead){
          const agentEl=overlay.querySelector(`[data-worker="${CSS.escape(worker.id)}"]`),position=project(vp,px,headY+.55,pz);
          if(agentEl&&position){
            agentEl.style.left=`${position.x}px`;agentEl.style.top=`${position.y}px`;
            agentEl.classList.toggle('walking',walking);agentEl.classList.toggle('handoff',coordination);
            if(agentEl.dataset.motion!==motionKey){
              agentEl.dataset.motion=motionKey;
              const statusEl=agentEl.querySelector('.scene-agent-label small');
              if(statusEl)statusEl.textContent=motionText||`${worker.progress}% · ${worker.status}`;
              agentEl.setAttribute('aria-label',`选择 ${worker.name}，${motionText||worker.status}`);
            }
          }
        }
        return {x:px,z:pz};
      }
      const cycleLength=42;
      function routePoint(points,progress){
        const lengths=[];let total=0;for(let i=1;i<points.length;i++){const length=Math.hypot(points[i].x-points[i-1].x,points[i].z-points[i-1].z);lengths.push(length);total+=length;}
        let distance=clamp(progress,0,1)*total;for(let i=0;i<lengths.length;i++){if(distance<=lengths[i]||i===lengths.length-1){const t=lengths[i]?distance/lengths[i]:1,a=points[i],b=points[i+1];return {x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t,yaw:Math.atan2(b.x-a.x,b.z-a.z)};}distance-=lengths[i];}
        return {...points[points.length-1],yaw:0};
      }
      agentState.forEach(({worker,index,slot:[cx,cz]})=>{
        const phase=(time+index*7)%cycleLength,poses=[];
        deskSlots.forEach(([dx,dz],deskIndex)=>{
          const lead=deskIndex===0,child=deskIndex===1,seat={x:cx+dx,z:cz+dz-.91};
          const motionPhase=(phase+cycleLength-(child?1.15:0))%cycleLength;
          const active=lead||child;let stand=0,walking=false,coordination=false,position=seat,yaw=0,motionKey='work',motionText='';
          if(active){
            const startZ=dz-.91,targetX=lead?-.48:.48;
            // Keep the handoff in the pod's front aisle. The old center target crossed
            // the dispatch console; this point stays outside its footprint and follows
            // the clear aisle beside each work pod.
            const sign=lead?-1:1,zDirection=cz<0?1:-1;
            const frontZ=cz+zDirection*3.12,aisleApproachZ=frontZ-zDirection*.2;
            const targetZ=cz+zDirection*2.97;
            const outbound=[seat,{x:cx+sign*2.42,z:cz+startZ},{x:cx+sign*2.42,z:aisleApproachZ},{x:cx+targetX,z:aisleApproachZ},{x:cx+targetX,z:targetZ}];
            const inbound=[...outbound].reverse();
            if(motionPhase>=3.5&&motionPhase<4.7){stand=smoothStep((motionPhase-3.5)/1.2);motionKey='rising';motionText='起身准备协同';}
            else if(motionPhase>=4.7&&motionPhase<8.3){stand=1;walking=true;motionKey='outbound';motionText='前往对接点';const point=routePoint(outbound,smoothStep((motionPhase-4.7)/3.6));position={x:point.x,z:point.z};yaw=point.yaw;}
            else if(motionPhase>=8.3&&motionPhase<11.8){stand=1;coordination=true;motionKey='handoff';motionText='主Agent ↔ 子Agent对接';position={x:cx+targetX,z:targetZ};yaw=lead?Math.PI/2:-Math.PI/2;}
            else if(motionPhase>=11.8&&motionPhase<15.4){stand=1;walking=true;motionKey='returning';motionText='返回工位';const point=routePoint(inbound,smoothStep((motionPhase-11.8)/3.6));position={x:point.x,z:point.z};yaw=point.yaw;}
            else if(motionPhase>=15.4&&motionPhase<16.6){stand=1-smoothStep((motionPhase-15.4)/1.2);motionKey='seating';motionText='回到工位 · 继续作业';}
          }
          poses[deskIndex]=drawDeskRobot(position.x,position.z,index,deskIndex,lead?1.0:.9,worker,lead,{stand,walking,coordination,yaw,motionKey,motionText});
        });
        const childPhase=(phase+cycleLength-1.15)%cycleLength;
        if(phase>=8.3&&phase<11.8&&childPhase>=8.3&&childPhase<11.8){
          const lead=poses[0],child=poses[1],accent=accentHex[index%accentHex.length],midX=(lead.x+child.x)/2,midZ=(lead.z+child.z)/2,length=Math.hypot(child.x-lead.x,child.z-lead.z);
          cyl(vp,midX,1.42,midZ,.045,length,.045,accent,Math.PI/2,4);
          const packet=(time*.9)%1;
          ball(vp,lead.x+(child.x-lead.x)*packet,1.42,midZ,.095,.095,.095,theme==='light'?'#fff1b7':'#ffe28a',4);
          ball(vp,lead.x,1.42,lead.z,.07,.07,.07,accent,4);ball(vp,child.x,1.42,child.z,.07,.07,.07,accent,4);
        }
      });
      drawRoomLabels(vp);
    }
    function frame(stamp){if(disposed)return;resize();const time=stamp/1000;const {vp,eye}=cameraMatrices();drawWorld(time,vp,eye);raf=requestAnimationFrame(frame);}
    let lastHoveredAgent=null,overlayHoveredAgent=null;
    const pickAgent=(event)=>{const rect=canvas.getBoundingClientRect(),x=event.clientX-rect.left,y=event.clientY-rect.top;let found=null,best=1;for(const item of agentPositions){const dx=(x-item.x)/34,dy=(y-item.y)/48,distance=dx*dx+dy*dy;if(distance<best){best=distance;found=item.id;}}overlay.querySelectorAll('.scene-agent-hit').forEach((el)=>el.classList.toggle('hovered',el.dataset.worker===found));if(found!==lastHoveredAgent&&found)onHover(found);lastHoveredAgent=found;canvas.style.cursor=found?'pointer':'grab';return found;};
    const onOverlayHover=(event)=>{const hit=event.target.closest('.scene-agent-hit');if(hit&&hit.dataset.worker!==overlayHoveredAgent){overlayHoveredAgent=hit.dataset.worker;onHover(overlayHoveredAgent);}};
    const onOverlayLeave=()=>{overlayHoveredAgent=null;};
    const onDown=(event)=>{canvas.setPointerCapture(event.pointerId);dragState={x:event.clientX,y:event.clientY,startX:event.clientX,startY:event.clientY,moved:false};canvas.classList.add('dragging');};
    const onMove=(event)=>{if(!dragState){pickAgent(event);return;}const dx=event.clientX-dragState.x,dy=event.clientY-dragState.y;if(Math.hypot(event.clientX-dragState.startX,event.clientY-dragState.startY)>5)dragState.moved=true;if(dragState.moved){camera.yaw-=dx*.006;camera.pitch=clamp(camera.pitch+dy*.004,.34,1.48);}dragState={...dragState,x:event.clientX,y:event.clientY};};
    const onUp=(event)=>{const wasClick=dragState&&!dragState.moved;dragState=null;canvas.classList.remove('dragging');if(wasClick){const id=pickAgent(event);if(id)onSelect(id,{details:false});}};
    const onCancel=()=>{dragState=null;canvas.classList.remove('dragging');};
    const onLeave=()=>{if(!dragState){overlay.querySelectorAll('.scene-agent-hit.hovered').forEach((el)=>el.classList.remove('hovered'));canvas.style.cursor='grab';}};
    const onWheel=(event)=>{event.preventDefault();const multiplier=event.deltaMode===1?16:event.deltaMode===2?canvas.clientHeight:1;zoomBy(clamp(event.deltaY*multiplier,-120,120)*.012);};
    const onDouble=(event)=>{const id=pickAgent(event);if(id)onSelect(id,{details:true});else resetCamera();};
    const onOverlayDouble=(event)=>{const target=event.target.closest('.scene-agent-hit');if(!target)return;event.preventDefault();event.stopPropagation();onSelect(target.dataset.worker,{details:true});};
    canvas.addEventListener('pointerdown',onDown);canvas.addEventListener('pointermove',onMove);canvas.addEventListener('pointerup',onUp);canvas.addEventListener('pointercancel',onCancel);canvas.addEventListener('pointerleave',onLeave);canvas.addEventListener('wheel',onWheel,{passive:false});canvas.addEventListener('dblclick',onDouble);overlay.addEventListener('pointerover',onOverlayHover);overlay.addEventListener('pointerleave',onOverlayLeave);overlay.addEventListener('dblclick',onOverlayDouble);
    raf=requestAnimationFrame(frame);
    active={dispose(){disposed=true;cancelAnimationFrame(raf);resizeObserver?.disconnect();canvas.removeEventListener('pointerdown',onDown);canvas.removeEventListener('pointermove',onMove);canvas.removeEventListener('pointerup',onUp);canvas.removeEventListener('pointercancel',onCancel);canvas.removeEventListener('pointerleave',onLeave);canvas.removeEventListener('wheel',onWheel);canvas.removeEventListener('dblclick',onDouble);overlay.removeEventListener('pointerover',onOverlayHover);overlay.removeEventListener('pointerleave',onOverlayLeave);overlay.removeEventListener('dblclick',onOverlayDouble);for(const mesh of Object.values(meshes)){gl.deleteBuffer(mesh.position);gl.deleteBuffer(mesh.normal);}roomLabels.forEach((texture)=>gl.deleteTexture(texture));gl.deleteBuffer(labelPositions);gl.deleteBuffer(labelUvs);gl.deleteProgram(roomLabelProgram);gl.deleteProgram(program);}};
  }
  function unmount(){if(active&&active.dispose)active.dispose();active=null;}
  window.Tianshu3D={mount,unmount,zoomIn(){zoomBy(-CAMERA_ZOOM_STEP);},zoomOut(){zoomBy(CAMERA_ZOOM_STEP);},resetCamera};
})();
