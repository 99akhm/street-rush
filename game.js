import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';

// STREET RUSH 3D v1.0 — rebuilt track and driving loop
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9bc7df);
scene.fog = new THREE.Fog(0x9bc7df, 115, 285);
const camera = new THREE.PerspectiveCamera(58, innerWidth/innerHeight, .1, 420);
const renderer = new THREE.WebGLRenderer({antialias:true, powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(devicePixelRatio||1, 1.5));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
document.body.prepend(renderer.domElement);
scene.add(new THREE.HemisphereLight(0xe8f5ff,0x40543d,2.0));
const sun = new THREE.DirectionalLight(0xffe6c1,2.25); sun.position.set(-45,70,35); scene.add(sun);
const mat=(c,r=.8,m=0)=>new THREE.MeshStandardMaterial({color:c,roughness:r,metalness:m});
const grass=mat(0x477d4d), asphalt=mat(0x252d36,.94), white=mat(0xf3f1e8), red=mat(0xe34a3d), yellow=mat(0xffc64b), dark=mat(0x101923), glass=mat(0x102d40,.18,.35);
const ground=new THREE.Mesh(new THREE.PlaneGeometry(360,340),grass); ground.rotation.x=-Math.PI/2; ground.position.y=-.42; scene.add(ground);

// Closed flowing circuit. Every feature is generated from this same centerline.
const anchors=[
 [0,0,43],[17,0,43],[30,0,37],[36,0,25],[34,0,13],[25,0,5],[12,0,3],
 [5,0,-7],[10,0,-20],[23,0,-29],[30,0,-42],[22,0,-53],[7,0,-57],
 [-10,0,-54],[-25,0,-45],[-34,0,-32],[-32,0,-19],[-22,0,-10],
 [-31,0,1],[-39,0,14],[-36,0,28],[-25,0,39],[-11,0,44]
].map(p=>new THREE.Vector3(...p));
const curve=new THREE.CatmullRomCurve3(anchors,true,'catmullrom',.22);
const ROAD_W=10, N=640;
function frame(t){
 const p=curve.getPointAt((t%1+1)%1), tan=curve.getTangentAt((t%1+1)%1).normalize();
 const side=new THREE.Vector3(-tan.z,0,tan.x).normalize();
 return {p,tan,side};
}
function ribbon(offset,width,y,material,segments=N){
 const pos=[],uv=[],idx=[];
 for(let i=0;i<=segments;i++){
  const t=i/segments,{p,side}=frame(t);
  for(const s of [-1,1]){const v=p.clone().addScaledVector(side,offset+s*width/2);pos.push(v.x,y,v.z);uv.push(i/segments*30,(s+1)/2)}
  if(i<segments){let a=i*2;idx.push(a,a+1,a+2,a+1,a+3,a+2)}
 }
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();
 const mesh=new THREE.Mesh(g,material);mesh.material.side=THREE.DoubleSide;scene.add(mesh);return mesh;
}
ribbon(0,ROAD_W,0,asphalt);
ribbon(-ROAD_W/2+.18,.36,.055,white); ribbon(ROAD_W/2-.18,.36,.055,white);
ribbon(-ROAD_W/2+.65,.7,.07,red); ribbon(ROAD_W/2-.65,.7,.07,red);
// Broken center guide, subtle and aligned to the track.
for(let i=0;i<160;i+=2){const t=i/160,{p,tan}=frame(t);const q=frame((t+.006)%1).p;const d=q.clone().sub(p);const dash=new THREE.Mesh(new THREE.BoxGeometry(.13,.035,d.length()*.58),mat(0xb9c2c9));dash.position.set(p.x,.075,p.z);dash.rotation.y=Math.atan2(d.x,d.z);scene.add(dash)}
// Outer safety barriers follow the bends instead of sitting as unrelated props.
const railMat=mat(0xe8edf0,.55,.18), railRed=mat(0xd83b35,.65);
for(const sideSign of [-1,1]){
 for(let i=0;i<N;i+=5){
  const t=i/N,{p,side,tan}=frame(t),q=frame((t+.008)%1).p,d=q.clone().sub(p);
  const c=p.clone().addScaledVector(side,sideSign*(ROAD_W/2+1.35));
  const post=new THREE.Mesh(new THREE.BoxGeometry(.22,1.05,.22),railRed);post.position.set(c.x,.52,c.z);scene.add(post);
  if(i%10===0){const beam=new THREE.Mesh(new THREE.BoxGeometry(.22,.2,d.length()*2.2),railMat);beam.position.set(c.x,1.0,c.z);beam.rotation.y=Math.atan2(d.x,d.z);scene.add(beam)}
 }
}
// Scenic trees and trackside lamps.
const trunkMat=mat(0x63452d), leafMats=[mat(0x245d39),mat(0x2d7042),mat(0x397d49)];
for(let i=0;i<78;i++){
 const t=(i*.61803398875)%1,{p,side}=frame(t),sgn=i%2?1:-1;
 const c=p.clone().addScaledVector(side,sgn*(14+(i%4)*2));
 const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.18,.26,2,6),trunkMat);trunk.position.set(c.x,1,c.z);scene.add(trunk);
 const crown=new THREE.Mesh(new THREE.ConeGeometry(1.7,4.2,7),leafMats[i%3]);crown.position.set(c.x,3.8,c.z);scene.add(crown);
}
for(let i=0;i<32;i+=2){const {p,side}=frame(i/32),c=p.clone().addScaledVector(side,ROAD_W/2+3.3);
 const pole=new THREE.Mesh(new THREE.CylinderGeometry(.07,.1,4,8),dark);pole.position.set(c.x,2,c.z);scene.add(pole);
 const lamp=new THREE.Mesh(new THREE.BoxGeometry(.8,.16,.35),yellow);lamp.position.set(c.x,4,c.z);scene.add(lamp);
}
// Start/finish stripe crosses the road at t=0.
{
 const {p,tan,side}=frame(0);
 for(let i=0;i<20;i++){const s=-ROAD_W/2+(i+.5)*ROAD_W/20;
  const tile=new THREE.Mesh(new THREE.BoxGeometry(ROAD_W/20+.015,.055,.72),mat(i%2?0x111820:0xffffff));
  const c=p.clone().addScaledVector(side,s);tile.position.set(c.x,.09,c.z);tile.rotation.y=Math.atan2(tan.x,tan.z);scene.add(tile);
 }
}
// Decorative start gantry.
{
 const {p,side}=frame(0);const g=new THREE.Group();
 const a=new THREE.Mesh(new THREE.BoxGeometry(.45,5,.45),dark),b=a.clone(),top=new THREE.Mesh(new THREE.BoxGeometry(ROAD_W+2,.45,.6),dark);
 a.position.set(-ROAD_W/2-1,2.5,0);b.position.set(ROAD_W/2+1,2.5,0);top.position.y=5;g.add(a,b,top);
 for(let i=0;i<5;i++){const l=new THREE.Mesh(new THREE.BoxGeometry(.8,.35,.15),i<3?red:yellow);l.position.set(-3.2+i*1.6,4.65,.34);g.add(l)}
 g.position.set(p.x,0,p.z);g.rotation.y=Math.atan2(frame(0).tan.x,frame(0).tan.z);scene.add(g);
}
// Ramp is placed tangent-aligned on a fast straight.
const rampT=.285;
{
 const {p,tan}=frame(rampT);const ramp=new THREE.Group();
 const body=new THREE.Mesh(new THREE.BoxGeometry(ROAD_W*.72,.65,7),mat(0x182b3a,.5,.3));body.position.y=.32;ramp.add(body);
 const top=new THREE.Mesh(new THREE.BoxGeometry(ROAD_W*.68,.12,6.8),mat(0x19b9d1,.32,.2));top.position.set(0,.72,.15);top.rotation.x=-.13;ramp.add(top);
 ramp.position.set(p.x,.03,p.z);ramp.rotation.y=Math.atan2(tan.x,tan.z);scene.add(ramp);
}
// Vehicle model: local +Z is forward.
function makeCar(color){
 const root=new THREE.Group(),paint=mat(color,.22,.62),tire=mat(0x080c10,.95),rim=mat(0xbac7d2,.22,.82),lamp=mat(0xdff7ff,.16);
 function box(w,h,d,x,y,z,m){const o=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),m);o.position.set(x,y,z);root.add(o);return o}
 box(1.92,.48,4.1,0,.53,0,paint);box(1.78,.22,1.35,0,.78,1.25,paint);
 box(1.48,.65,1.85,0,1.02,-.25,glass);box(1.22,.13,1.08,0,1.39,-.25,paint);
 box(1.9,.17,.5,0,.58,-1.92,dark);box(2.15,.12,.48,0,1.08,-2.02,dark);
 for(const x of [-.98,.98])for(const z of [-1.28,1.28]){
  const w=new THREE.Mesh(new THREE.CylinderGeometry(.39,.39,.27,18),tire);w.rotation.z=Math.PI/2;w.position.set(x,.39,z);root.add(w);
  const h=new THREE.Mesh(new THREE.CylinderGeometry(.22,.22,.29,14),rim);h.rotation.z=Math.PI/2;h.position.set(x*1.01,.39,z);root.add(h);
 }
 for(const x of [-.62,.62]){box(.42,.12,.1,x,.72,2.04,lamp);box(.38,.1,.08,x,.68,-2.04,mat(0xff3030))}
 return root;
}
const player=makeCar(0xe52f42);scene.add(player);
const rivals=[makeCar(0xffb52e),makeCar(0x39a9ff),makeCar(0xb78cff)];
const rivalT=[.14,.47,.72];
const controls={left:false,right:false,gas:false,brake:false};
function clearControls(){document.querySelectorAll('[data-control]').forEach(b=>{controls[b.dataset.control]=false;b.classList.remove('active')})}
document.querySelectorAll('[data-control]').forEach(btn=>{
 const key=btn.dataset.control;let pid=null;
 btn.addEventListener('pointerdown',e=>{e.preventDefault();if(pid!==null)return;pid=e.pointerId;try{btn.setPointerCapture(pid)}catch{}controls[key]=true;btn.classList.add('active')});
 const up=e=>{if(pid===null||e.pointerId!==pid)return;e.preventDefault();pid=null;controls[key]=false;btn.classList.remove('active')};
 btn.addEventListener('pointerup',up);btn.addEventListener('pointercancel',up);btn.addEventListener('lostpointercapture',()=>{pid=null;controls[key]=false;btn.classList.remove('active')});
});
window.addEventListener('blur',clearControls);document.addEventListener('visibilitychange',()=>{if(document.hidden)clearControls()});
let speed=0,started=false,time=0,laps=0,air=0,vertical=0,last=performance.now(),prevT=0,trackT=0;
const $=id=>document.getElementById(id);
function placeCar(t){const {p,tan}=frame(t);player.position.set(p.x,.22,p.z);player.rotation.y=Math.atan2(tan.x,tan.z)}
function reset(){speed=0;time=0;laps=0;air=0;vertical=0;trackT=.012;prevT=trackT;placeCar(trackT);rivalT[0]=.14;rivalT[1]=.47;rivalT[2]=.72;clearControls();started=true;$('overlay').classList.add('hidden');$('lap').textContent='LAP 1 / 3';$('card').innerHTML=initialCard}
const initialCard='<h1>STREET RUSH</h1><div class="tag">3D ARCADE RACING</div><p>Новая извилистая трасса, спортивный автомобиль и трамплин. Удерживай кнопки для управления.</p><button id="start">СТАРТОВАТЬ</button><p>v1.0 · iPhone ready</p>';
$('card').innerHTML=initialCard;
$('start').addEventListener('click',reset);
$('restart').addEventListener('click',()=>{$('overlay').classList.remove('hidden');started=false;speed=0;clearControls();$('card').innerHTML=initialCard;$('start').addEventListener('click',reset,{once:true})});
function fmt(t){const m=Math.floor(t/60),s=(t%60).toFixed(2).padStart(5,'0');return String(m).padStart(2,'0')+':'+s}
function nearestTrackT(pos){
 let best=1e9,bestT=trackT;
 for(let i=0;i<220;i++){const t=i/220,{p}=frame(t),d=pos.distanceToSquared(p);if(d<best){best=d;bestT=t}}
 return {t:bestT,d:Math.sqrt(best)};
}
function update(dt){
 if(started){
  time+=dt;
  if(controls.gas&&!controls.brake)speed=Math.min(43,speed+24*dt);
  else if(controls.brake){if(speed>0)speed=Math.max(0,speed-39*dt);else speed=Math.max(-13,speed-15*dt)}
  else speed+=(speed>0?-5.2: speed<0?5.2:0)*dt;
  const steer=(controls.left?1:0)-(controls.right?1:0);
  player.rotation.y+=steer*2.15*Math.max(.22,Math.abs(speed)/13)*dt*(speed<0?-1:1);
  const forward=new THREE.Vector3(Math.sin(player.rotation.y),0,Math.cos(player.rotation.y));
  player.position.addScaledVector(forward,speed*dt);
  const near=nearestTrackT(new THREE.Vector3(player.position.x,0,player.position.z));
  const f=frame(near.t),delta=new THREE.Vector3(player.position.x-f.p.x,0,player.position.z-f.p.z);
  const lateral=delta.dot(f.side);
  if(Math.abs(lateral)>ROAD_W*.58)speed*=Math.max(0,1-1.8*dt);
  if(Math.abs(lateral)>ROAD_W*.95)speed*=Math.max(0,1-3.5*dt);
  // Lap detection: cross the start/finish sector in the forward direction.
  const nowT=near.t;
  if(prevT>.88&&nowT<.12&&speed>3){laps++;if(laps>=3){started=false;speed=0;$('overlay').classList.remove('hidden');$('card').innerHTML='<h1>FINISH!</h1><div class="tag">RACE COMPLETE</div><p>Твоё время: '+fmt(time)+'</p><button id="start">ЕЩЁ ЗАЕЗД</button>';$('start').addEventListener('click',reset,{once:true})}}
  prevT=nowT;trackT=nowT;
  // Jump when reaching the ramp on the correct section of track.
  const rampFrame=frame(rampT),rampDist=player.position.distanceTo(new THREE.Vector3(rampFrame.p.x,player.position.y,rampFrame.p.z));
  if(rampDist<3.2&&speed>10&&air<=0){air=.78;vertical=9.4}
  if(air>0){air-=dt;vertical-=19*dt;player.position.y=Math.max(.22,player.position.y+vertical*dt);if(player.position.y<=.22){player.position.y=.22;air=0;vertical=0}}
  for(let i=0;i<rivals.length;i++){rivalT[i]=(rivalT[i]+dt*(.035+i*.004))%1;const {p,tan}=frame(rivalT[i]);rivals[i].position.set(p.x,.22,p.z);rivals[i].rotation.y=Math.atan2(tan.x,tan.z)}
 }
 $('speed').innerHTML=String(Math.round(Math.abs(speed)*5.1)).padStart(3,'0')+' <small>KM/H</small>';
 $('lap').textContent='LAP '+Math.min(laps+1,3)+' / 3';$('timer').textContent=fmt(time);
 const target=new THREE.Vector3(player.position.x,0,player.position.z);
 const offset=new THREE.Vector3(0,12,-17).applyAxisAngle(new THREE.Vector3(0,1,0),player.rotation.y);
 camera.position.lerp(target.clone().add(offset),.095);camera.lookAt(target.clone().add(new THREE.Vector3(0,1.2,0)));
}
placeCar(.012);camera.position.set(0,18,65);camera.lookAt(0,0,0);
function animate(now){requestAnimationFrame(animate);const dt=Math.min((now-last)/1000,.033);last=now;update(dt);renderer.render(scene,camera)}
requestAnimationFrame(animate);
addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.5));renderer.setSize(innerWidth,innerHeight)});
