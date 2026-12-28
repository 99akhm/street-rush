import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';

const scene=new THREE.Scene();
scene.background=new THREE.Color(0x9bc8e3);
scene.fog=new THREE.Fog(0x9bc8e3,95,230);
const camera=new THREE.PerspectiveCamera(54,innerWidth/innerHeight,.1,260);
const renderer=new THREE.WebGLRenderer({antialias:false,powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.5));
renderer.setSize(innerWidth,innerHeight);
renderer.outputColorSpace=THREE.SRGBColorSpace;
renderer.shadowMap.enabled=false;
document.body.prepend(renderer.domElement);
scene.add(new THREE.HemisphereLight(0xe4f4ff,0x40513a,2.1));
const sun=new THREE.DirectionalLight(0xffedcf,2.1);sun.position.set(-25,40,20);scene.add(sun);
const mat=(c,r=.8,m=0)=>new THREE.MeshStandardMaterial({color:c,roughness:r,metalness:m});
const grass=mat(0x39734b),asphalt=mat(0x303943),white=mat(0xf1eee2),red=mat(0xd94b43),dark=mat(0x10151c),glass=mat(0x142c3d,.18,.35);
const ground=new THREE.Mesh(new THREE.PlaneGeometry(230,190),grass);ground.rotation.x=-Math.PI/2;ground.position.y=-.3;scene.add(ground);
const RX=36,RZ=22,W=6;
function ring(ox,oz,ix,iz,y,material){
 const s=new THREE.Shape();for(let i=0;i<=180;i++){let a=i/180*Math.PI*2,x=Math.cos(a)*ox,z=Math.sin(a)*oz;i?s.lineTo(x,z):s.moveTo(x,z)}
 const h=new THREE.Path();for(let i=180;i>=0;i--){let a=i/180*Math.PI*2,x=Math.cos(a)*ix,z=Math.sin(a)*iz;i===180?h.moveTo(x,z):h.lineTo(x,z)}
 s.holes.push(h);const mesh=new THREE.Mesh(new THREE.ShapeGeometry(s,2),material);mesh.rotation.x=-Math.PI/2;mesh.position.y=y;scene.add(mesh);
}
ring(RX+W,RZ+W,RX-W,RZ-W,.015,asphalt);
function line(rx,rz,color,r=.18){let pts=[];for(let i=0;i<180;i++){let a=i/180*Math.PI*2;pts.push(new THREE.Vector3(Math.cos(a)*rx,.08,Math.sin(a)*rz))}
 let curve=new THREE.CatmullRomCurve3(pts,true);scene.add(new THREE.Mesh(new THREE.TubeGeometry(curve,180,r,5,true),mat(color)))}
line(RX+W-.25,RZ+W-.25,0xf5f2e8,.17);line(RX-W+.25,RZ-W+.25,0xf5f2e8,.17);
for(let i=0;i<64;i+=2){let a=i/64*Math.PI*2,b=(i+1)/64*Math.PI*2,p=new THREE.Vector3(Math.cos(a)*RX,.09,Math.sin(a)*RZ),q=new THREE.Vector3(Math.cos(b)*RX,.09,Math.sin(b)*RZ),d=q.clone().sub(p);let m=new THREE.Mesh(new THREE.BoxGeometry(d.length(),.04,.16),white);m.position.copy(p).add(q).multiplyScalar(.5);m.rotation.y=-Math.atan2(d.z,d.x);scene.add(m)}
// Kerb blocks
for(let i=0;i<72;i++){let a=i/72*Math.PI*2;for(const sign of [-1,1]){let rx=RX+sign*(W-.25),rz=RZ+sign*(W-.25);let b=new THREE.Mesh(new THREE.BoxGeometry(1.2,.12,.55),i%2?red:white);b.position.set(Math.cos(a)*rx,.13,Math.sin(a)*rz);b.rotation.y=-a;scene.add(b)}}
// Four alternating chicanes: offset safety blocks make the longer course more technical.
const barrierMat=mat(0xf0f0e8,.7),barrierRed=mat(0xd63e36,.7);
function barrier(x,z,w,d){
 const g=new THREE.Group();
 const body=new THREE.Mesh(new THREE.BoxGeometry(w,.75,d),barrierMat);body.position.y=.38;g.add(body);
 for(let i=-Math.floor(w/1.5);i<=Math.floor(w/1.5);i++){
  const stripe=new THREE.Mesh(new THREE.BoxGeometry(.48,.78,.04),barrierRed);
  stripe.position.set(i*1.5,.38,d/2+.025);g.add(stripe);
 }
 g.position.set(x,0,z);scene.add(g);
}
// Staggered gate pairs on the straights. Each leaves a clear alternate lane.
barrier(-15,-RZ+3.0,5.2,.65); barrier(-15,-RZ-4.1,5.2,.65);
barrier(15,RZ-3.0,5.2,.65); barrier(15,RZ+4.1,5.2,.65);
barrier(RX-3.0,-10,.65,5.2); barrier(RX+4.1,-10,.65,5.2);
barrier(-RX+3.0,10,.65,5.2); barrier(-RX-4.1,10,.65,5.2);
// Start/finish line: transverse across the road, perpendicular to travel
for(let i=0;i<16;i++){
 const tile=new THREE.Mesh(new THREE.BoxGeometry(.55,.05,.55),mat(i%2?0x111111:0xffffff));
 tile.position.set(-4.4+i*.58,.12,RZ);
 scene.add(tile);
}
// Ramp on the far straight, visible and solid-looking
const rampMat=mat(0x1c2834,.65,.25),rampTop=mat(0x26b8d2,.35,.2);
const ramp=new THREE.Group();ramp.position.set(0,.1,-RZ);ramp.rotation.y=Math.PI/2;
const wedge=new THREE.Mesh(new THREE.BoxGeometry(5,1.25,8),rampMat);wedge.position.set(0,.55,0);wedge.rotation.x=-.16;ramp.add(wedge);
const strip=new THREE.Mesh(new THREE.BoxGeometry(4.5,.08,7.6),rampTop);strip.position.set(0,1.15,.1);strip.rotation.x=-.16;ramp.add(strip);scene.add(ramp);
// Stadium scenery
for(let i=0;i<44;i++){let a=i/44*Math.PI*2,x=Math.cos(a)*53,z=Math.sin(a)*39;let trunk=new THREE.Mesh(new THREE.CylinderGeometry(.18,.24,1.8,6),mat(0x65472e));trunk.position.set(x,.7,z);scene.add(trunk);let crown=new THREE.Mesh(new THREE.ConeGeometry(1.5,3.4,7),mat(i%2?0x1e5738:0x286844));crown.position.set(x,3,z);scene.add(crown)}
// Sports coupe model, forward is local +Z
function makeCar(color){
 const root=new THREE.Group(),paint=mat(color,.24,.68),tire=mat(0x090d12,.95),rim=mat(0x9ba9b5,.25,.8),lamp=mat(0xeaf8ff,.2);
 function box(w,h,d,x,y,z,material){let o=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),material);o.position.set(x,y,z);root.add(o);return o}
 const lower=box(1.75,.42,3.65,0,.53,0,paint);
 const hood=box(1.62,.22,1.15,0,.76,1.15,paint);
 const cabin=box(1.35,.58,1.65,0,.98,-.25,glass);
 const roof=box(1.1,.12,.95,0,1.29,-.25,paint);
 box(1.62,.18,.55,0,.55,-1.62,dark); // rear diffuser
 box(2.05,.12,.45,0,1.03,-1.82,dark); // spoiler
 for(const x of [-.88,.88])for(const z of [-1.15,1.15]){
  let wheel=new THREE.Mesh(new THREE.CylinderGeometry(.38,.38,.25,16),tire);wheel.rotation.z=Math.PI/2;wheel.position.set(x,.38,z);root.add(wheel);
  let hub=new THREE.Mesh(new THREE.CylinderGeometry(.19,.19,.27,12),rim);hub.rotation.z=Math.PI/2;hub.position.set(x*1.01,.38,z);root.add(hub)
 }
 for(const x of [-.55,.55]){box(.35,.12,.08,x,.68,1.85,lamp);box(.35,.1,.08,x,.68,-1.85,mat(0xff3333))}
 return root;
}
const player=makeCar(0xe52e3e);scene.add(player);player.position.set(0,.25,RZ);player.rotation.y=-Math.PI/2;
const rivals=[makeCar(0xffb52e),makeCar(0x39a9ff),makeCar(0xb78cff)];const rivalA=[.8,2.8,4.7];
const controls={left:false,right:false,gas:false,brake:false};
function release(key,btn){controls[key]=false;btn.classList.remove('active')}
document.querySelectorAll('[data-control]').forEach(btn=>{
 const key=btn.dataset.control;let pid=null;
 btn.addEventListener('pointerdown',e=>{e.preventDefault();if(pid!==null)return;pid=e.pointerId;try{btn.setPointerCapture(pid)}catch{}controls[key]=true;btn.classList.add('active')});
 const up=e=>{if(pid===null||e.pointerId!==pid)return;e.preventDefault();pid=null;release(key,btn)};
 btn.addEventListener('pointerup',up);btn.addEventListener('pointercancel',up);btn.addEventListener('lostpointercapture',()=>{pid=null;release(key,btn)});
});
function clearControls(){for(const b of document.querySelectorAll('[data-control]')){controls[b.dataset.control]=false;b.classList.remove('active')}}
window.addEventListener('blur',clearControls);document.addEventListener('visibilitychange',()=>{if(document.hidden)clearControls()});
let speed=0,started=false,time=0,laps=0,lastLap=-10,last=performance.now(),air=0,vertical=0;
const $=id=>document.getElementById(id);
function start(){speed=0;time=0;laps=0;lastLap=0;air=0;vertical=0;started=true;player.position.set(0,.25,RZ);player.rotation.y=-Math.PI/2;clearControls();$('overlay').classList.add('hidden')}
$('start').addEventListener('click',start);$('restart').addEventListener('click',()=>{$('overlay').classList.remove('hidden');start()});
function fmt(t){let m=Math.floor(t/60),s=(t%60).toFixed(2).padStart(5,'0');return String(m).padStart(2,'0')+':'+s}
function update(dt){
 if(started){
  time+=dt;
  // Arcade transmission: brake first slows to zero, then drives backwards while held.
  if(controls.gas && !controls.brake) speed=Math.min(34,speed+20*dt);
  else if(controls.brake){
    if(speed>0) speed=Math.max(0,speed-34*dt);
    else speed=Math.max(-11,speed-12*dt);
  } else {
    if(speed>0) speed=Math.max(0,speed-4.2*dt);
    else speed=Math.min(0,speed+5*dt);
  }
  // Left/right buttons match the direction shown on screen.
  const steer=(controls.left?1:0)-(controls.right?1:0);
  player.rotation.y+=steer*2.0*Math.max(.18,Math.abs(speed)/12)*dt*(speed<0?-1:1);
  const forward=new THREE.Vector3(Math.sin(player.rotation.y),0,Math.cos(player.rotation.y));
  player.position.addScaledVector(forward,speed*dt);
  // Ramp jump zone on the back straight
  const onRamp=Math.abs(player.position.z+RZ)<2.8&&Math.abs(player.position.x)<RX+W&&speed>8;
  if(onRamp&&air===0){air=.72;vertical=8.5}
  if(air>0){air-=dt;vertical-=19*dt;player.position.y=Math.max(.25,player.position.y+vertical*dt);if(player.position.y<=.25){player.position.y=.25;air=0;vertical=0}}
  const norm=Math.sqrt((player.position.x/RX)**2+(player.position.z/RZ)**2);
  if(norm<.65||norm>1.34)speed=Math.max(0,speed-23*dt);
  for(let i=0;i<rivals.length;i++){rivalA[i]+=dt*(.31+i*.035);let a=rivalA[i];rivals[i].position.set(Math.cos(a)*RX,.25,Math.sin(a)*RZ);rivals[i].rotation.y=-a+Math.PI/2}
  if(player.position.z>RZ-1&&player.position.z<RZ+1&&Math.abs(player.position.x)<2.2&&speed>3&&time-lastLap>5){laps++;lastLap=time;if(laps>=3){started=false;speed=0;$('overlay').classList.remove('hidden');$('card').innerHTML='<h1>FINISH!</h1><div class="tag">RACE COMPLETE</div><p>Твоё время: '+fmt(time)+'</p><button id="start">ЕЩЁ ЗАЕЗД</button>';$('start').addEventListener('click',start)}}
 }
 $('speed').innerHTML=String(Math.round(Math.abs(speed)*6)).padStart(3,'0')+' <small>KM/H</small>';$('lap').textContent='LAP '+Math.min(laps+1,3)+' / 3';$('timer').textContent=fmt(time);
 const target=new THREE.Vector3(player.position.x,0,player.position.z);
 const offset=new THREE.Vector3(0,16,-18).applyAxisAngle(new THREE.Vector3(0,1,0),player.rotation.y);
 camera.position.lerp(target.clone().add(offset),.085);camera.lookAt(target);
}
function animate(now){requestAnimationFrame(animate);const dt=Math.min((now-last)/1000,.033);last=now;update(dt);renderer.render(scene,camera)}
camera.position.set(0,20,20);camera.lookAt(0,0,0);requestAnimationFrame(animate);
addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.5));renderer.setSize(innerWidth,innerHeight)});
