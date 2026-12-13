import { useEffect, useRef } from "react";

// A transparent, locally warped atmospheric material. The original lobby
// background remains underneath, including its existing stars and colors.
const vertexSource = `
attribute vec2 aPosition;
void main() { gl_Position = vec4(aPosition, 0.0, 1.0); }
`;
const fragmentSource = `
precision mediump float;
uniform vec2 uResolution;
uniform vec4 uPanel;
uniform vec4 uWake[6];
uniform float uTime;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 4375.13);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f*f*(3.0-2.0*f);
  return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),
             mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),f.x),f.y);
}
float field(vec2 p) {
  return .58*noise(p)+.28*noise(p*2.03+vec2(7.2,3.8))+
         .14*noise(p*4.11+vec2(2.4,8.1));
}
void main() {
  vec2 uv=gl_FragCoord.xy/uResolution;
  uv.y=1.0-uv.y;
  vec2 aspect=vec2(uResolution.x/uResolution.y,1.);
  vec2 p=uv*aspect;
  vec2 warped=p;
  float energy=0.;
  float curl=0.;
  for(int i=0;i<6;i++) {
    vec4 w=uWake[i];
    vec2 d=p-w.xy*aspect;
    vec2 direction=vec2(cos(w.z),sin(w.z));
    float reach=exp(-dot(d,d)*12.0)*w.w;
    float bend=dot(d,vec2(-direction.y,direction.x));
    warped+=reach*(direction*.11+vec2(-d.y,d.x)*(.7+bend*.8));
    energy+=reach*.42;
    curl+=reach*bend;
  }
  float drift=uTime*.027;
  vec2 q=warped*3.1+vec2(drift,-drift*.7);
  float veil=field(q+vec2(field(q*.85)*1.6,field(q*.9+4.)*1.6));
  float folds=sin(warped.y*15.+warped.x*3.4+veil*7.+curl*4.)*.5+.5;
  float mist=smoothstep(.15,.83,veil)*(.55+.45*folds);
  float colorMix=smoothstep(.15,.85,uv.x*.62+veil*.47+curl*.25);
  vec3 violet=vec3(.39,.25,.69);
  vec3 blue=vec3(.21,.39,.66);
  vec3 color=mix(violet,blue,colorMix);
  color=mix(color,vec3(.61,.49,.79),smoothstep(.72,.97,mist)*.28);
  // Feather the effect away from the entire center column.
  float outside=max(uPanel.x-uv.x,uv.x-uPanel.z);
  float mask=smoothstep(.005,.11,outside);
  float alpha=clamp(energy,0.,1.)*(.12+.40*mist)*mask;
  gl_FragColor=vec4(color,alpha);
}
`;

type Wake = { x:number; y:number; angle:number; power:number; born:number };

export function ClassicAmbientFlow() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const desktop = window.matchMedia("(hover: hover) and (pointer: fine) and (min-width: 760px)");
    let dispose: (() => void) | undefined;

    function start() {
      if (!canvas || motion.matches || !desktop.matches || dispose) return;
      const gl = canvas.getContext("webgl", {
        alpha: true, premultipliedAlpha: false, antialias: false,
        depth: false, stencil: false, powerPreference: "low-power",
      });
      if (!gl) return;
      const shader = (type:number, source:string) => {
        const s = gl.createShader(type);
        if (!s) return null;
        gl.shaderSource(s, source);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { gl.deleteShader(s); return null; }
        return s;
      };
      const vertex = shader(gl.VERTEX_SHADER, vertexSource);
      const fragment = shader(gl.FRAGMENT_SHADER, fragmentSource);
      const program = gl.createProgram();
      const buffer = gl.createBuffer();
      if (!vertex || !fragment || !program || !buffer) {
        if (vertex) gl.deleteShader(vertex);
        if (fragment) gl.deleteShader(fragment);
        if (program) gl.deleteProgram(program);
        if (buffer) gl.deleteBuffer(buffer);
        return;
      }
      gl.attachShader(program, vertex); gl.attachShader(program, fragment);
      gl.linkProgram(program);
      gl.deleteShader(vertex); gl.deleteShader(fragment);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        gl.deleteProgram(program); gl.deleteBuffer(buffer); return;
      }
      gl.useProgram(program);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, 1,1]), gl.STATIC_DRAW);
      const position = gl.getAttribLocation(program, "aPosition");
      if (position < 0) { gl.deleteBuffer(buffer); gl.deleteProgram(program); return; }
      gl.enableVertexAttribArray(position);
      gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
      const resolution = gl.getUniformLocation(program, "uResolution");
      const panelUniform = gl.getUniformLocation(program, "uPanel");
      const wakeUniform = gl.getUniformLocation(program, "uWake[0]");
      const timeUniform = gl.getUniformLocation(program, "uTime");
      const lobby = canvas.closest(".quiz-lobby-shell");
      const panel = lobby?.querySelector(".quiz-lobby-content");
      const data = new Float32Array(24);
      let wakes: Wake[] = [];
      let width=1, height=1, left=.3, right=.7;
      let frame=0;
      let previous: {x:number; y:number; time:number} | undefined;
      let lastWake=0;
      let lastDraw=0;
      let lost=false;

      function resize() {
        if (!canvas || !gl || lost) return;
        width=Math.max(1,canvas.clientWidth);
        height=Math.max(1,canvas.clientHeight);
        const scale=Math.min(.65, 1000/width, 620/height);
        canvas.width=Math.max(1,Math.round(width*scale));
        canvas.height=Math.max(1,Math.round(height*scale));
        gl.viewport(0,0,canvas.width,canvas.height);
        gl.uniform2f(resolution,canvas.width,canvas.height);
        const bounds=panel?.getBoundingClientRect();
        left=bounds ? bounds.left/width : .3;
        right=bounds ? bounds.right/width : .7;
        gl.uniform4f(panelUniform,left,0,right,1);
        gl.clearColor(0,0,0,0); gl.clear(gl.COLOR_BUFFER_BIT);
      }
      function draw(now:number) {
        frame=0;
        if (!gl || lost || document.hidden) return;
        wakes=wakes.filter(w=>now-w.born<3300);
        if (!wakes.length) { gl.clear(gl.COLOR_BUFFER_BIT); return; }
        if (now-lastDraw>=27) {
          lastDraw=now;
          data.fill(0);
          wakes.forEach((w,i)=>{
            const age=(now-w.born)/1000;
            const envelope=Math.min(1,age*8+.18)*Math.exp(-age*1.7);
            data.set([w.x,w.y,w.angle,w.power*envelope],i*4);
          });
          gl.uniform4fv(wakeUniform,data);
          gl.uniform1f(timeUniform,(now%120000)/1000);
          gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
        }
        frame=requestAnimationFrame(draw);
      }
      function pointer(event:PointerEvent) {
        if (event.pointerType!=="mouse" || lost || document.hidden) return;
        const x=event.clientX/width,y=event.clientY/height,now=performance.now();
        const old=previous;
        previous={x,y,time:now};
        if (!old || now-old.time>180) return;
        const target=event.target;
        if ((x>left-.015 && x<right+.015) || (target instanceof Element && target.closest("button,a,input,textarea,select,[role=dialog],.quiz-lobby-toolbar"))) return;
        const dx=(x-old.x)*width,dy=(y-old.y)*height;
        const speed=Math.hypot(dx,dy)/Math.max(8,now-old.time);
        if (speed<.16 || now-lastWake<65) return;
        lastWake=now;
        wakes.push({x,y,angle:Math.atan2(dy,dx),power:Math.min(1.05,.32+speed*.28),born:now});
        if(wakes.length>6)wakes.shift();
        if(!frame)frame=requestAnimationFrame(draw);
      }
      function clear() {
        previous=undefined; wakes=[];
        if(frame)cancelAnimationFrame(frame);
        frame=0;
        if(gl&&!lost)gl.clear(gl.COLOR_BUFFER_BIT);
      }
      function visibility(){if(document.hidden)clear();}
      function contextLost(event:Event){event.preventDefault();lost=true;clear();}
      function contextRestored(){dispose?.();dispose=undefined;start();}
      resize();
      const observer=typeof ResizeObserver!=="undefined" ? new ResizeObserver(resize) : undefined;
      if(panel)observer?.observe(panel);
      window.addEventListener("resize",resize);
      window.addEventListener("pointermove",pointer,{passive:true});
      window.addEventListener("blur",clear);
      document.addEventListener("visibilitychange",visibility);
      canvas.addEventListener("webglcontextlost",contextLost);
      canvas.addEventListener("webglcontextrestored",contextRestored);
      dispose=()=>{
        clear(); observer?.disconnect();
        window.removeEventListener("resize",resize);
        window.removeEventListener("pointermove",pointer);
        window.removeEventListener("blur",clear);
        document.removeEventListener("visibilitychange",visibility);
        canvas.removeEventListener("webglcontextlost",contextLost);
        canvas.removeEventListener("webglcontextrestored",contextRestored);
        gl.deleteBuffer(buffer); gl.deleteProgram(program);
      };
    }
    function sync() {
      if(motion.matches || !desktop.matches) { dispose?.(); dispose=undefined; }
      else start();
    }
    sync();
    motion.addEventListener("change",sync);
    desktop.addEventListener("change",sync);
    return ()=>{
      motion.removeEventListener("change",sync);
      desktop.removeEventListener("change",sync);
      dispose?.();
    };
  },[]);

  return <canvas ref={ref} aria-hidden="true" style={{
    position:"absolute", inset:0, width:"100%", height:"100%", pointerEvents:"none",
  }} />;
}
