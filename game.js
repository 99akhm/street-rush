import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x15231f);
scene.fog = new THREE.Fog(0x15231f, 38, 90);

const camera = new THREE.PerspectiveCamera(48, innerWidth/innerHeight, .1, 150);
camera.position.set(0, 29, 23);
camera.lookAt(0,0,0);

const renderer = new THREE.WebGLRenderer({antialias:true, powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
document.body.prepend(renderer.domElement);

scene.add(new THREE.HemisphereLight(0xc9e7ff,0x263b2b,2.0));
const sun = new THREE.DirectionalLight(0xffedcf,2.6);
sun.position.set(-15,28,12); sun.castShadow=true;
sun.shadow.mapSize.set(2048,2048);
sun.shadow.camera.left=-38; sun.shadow.camera.right=38; sun.shadow.camera.top=30; sun.shadow.camera.bottom=-30;
scene.add(sun);

const mat=(color,rough=.75,metal=0)=>new THREE.MeshStandardMaterial({color,roughness:rough,metalness:metal});
const grassMat=mat(0x294b37), roadMat=mat(0x343a42,.94), lineMat=mat(0xe4dfc9), darkMat=mat(0x11151a,.8);
const ground=new THREE.Mesh(new THREE.PlaneGeometry(100,80),grassMat); ground.rotation.x=-Math.PI/2; ground.position.y=-.18; ground.receiveShadow=true; scene.add(ground);

const RX=18, RZ=11, W=3.8;
function ringMesh(ox,oz,ix,iz,y,material){
  const shape=new THREE.Shape();
  for(let i=0;i<=160;i++){const a=i/160*Math.PI*2,x=Math.cos(a)*ox,z=Math.sin(a)*oz;i===0?shape.moveTo(x,z):shape.lineTo(x,z);}
  const hole=new THREE.Path();
  for(let i=160;i>=0;i--){const a=i/160*Math.PI*2,x=Math.cos(a)*ix,z=Math.sin(a)*iz;i===160?hole.moveTo(x,z):hole.lineTo(x,z);}
  shape.holes.push(hole);
  const geo=new THREE.ShapeGeometry(shape,4);
  // ShapeGeometry is XY; rotate to ground plane.
  const mesh=new THREE.Mesh(geo,material); mesh.rotation.x=-Math.PI/2; mesh.position.y=y; mesh.receiveShadow=true; scene.add(mesh); return mesh;
}
ringMesh(RX+W,RZ+W,RX-W,RZ-W,.015,roadMat);

// Painted outer and inner kerbs.
function ellipseLine(rx,rz,y,color,width=0.16){
  const pts=[]; for(let i=0;i<=192;i++){const a=i/192*Math.PI*2;pts.push(new THREE.Vector3(Math.cos(a)*rx,y,Math.sin(a)*rz));}
  const curve=new THREE.CatmullRomCurve3(pts);
  const mesh=new THREE.Mesh(new THREE.TubeGeometry(curve,192,width,6,true),mat(color,.8));
  mesh.castShadow=true; scene.add(mesh);
}
ellipseLine(RX+W,RZ+W,.08,0xe8e3d2,.12);
ellipseLine(RX-W,RZ-W,.08,0xe8e3d2,.12);

// Dashed center stripe.
for(let i=0;i<48;i+=2){
  const a=i/48*Math.PI*2, b=(i+.72)/48*Math.PI*2;
  const p1=new THREE.Vector3(Math.cos(a)*RX,.045,Math.sin(a)*RZ);
  const p2=new THREE.Vector3(Math.cos(b)*RX,.045,Math.sin(b)*RZ);
  const d=p2.clone().sub(p1), mesh=new THREE.Mesh(new THREE.BoxGeometry(d.length(),.035,.13),lineMat);
  mesh.position.copy(p1).add(p2).multiplyScalar(.5); mesh.rotation.y=-Math.atan2(d.z,d.x); scene.add(mesh);
}

// Start / finish checkerboard across track.
for(let z=0;z<2;z++)for(let i=0;i<12;i++){
  const m=new THREE.Mesh(new THREE.BoxGeometry(.48,.045,.42),mat((i+z)%2?0x111111:0xffffff));
  m.position.set(-2.75+i*.5,.07,RZ+W*.55+(z-.5)*.44); scene.add(m);
}

// Low-poly decorative trees outside the circuit.
const trunkMat=mat(0x60432d), leafMat=mat(0x1d392b);
for(let i=0;i<36;i++){
  const a=i/36*Math.PI*2, x=Math.cos(a)*27, z=Math.sin(a)*18;
  const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.16,.22,1.3,6),trunkMat); trunk.position.set(x,.65,z); trunk.castShadow=true; scene.add(trunk);
  const crown=new THREE.Mesh(new THREE.ConeGeometry(1.05,2.5,7),leafMat); crown.position.set(x,2.25,z); crown.castShadow=true; scene.add(crown);
}

function makeCar(color,isPlayer=false){
  const root=new THREE.Group();
  const paint=new THREE.MeshStandardMaterial({color,metalness:.48,roughness:.27});
  const glass=mat(0x172b3b,.18,.45), rubber=mat(0x090b0e,.9), lamp=mat(0xfff0c4,.2);
  const body=new THREE.Mesh(new THREE.BoxGeometry(1.35,.48,2.65),paint); body.position.y=.48; body.castShadow=true; root.add(body);
  const hood=new THREE.Mesh(new THREE.BoxGeometry(1.18,.16,.68),paint); hood.position.set(0,.72,.83); root.add(hood);
  const cabin=new THREE.Mesh(new THREE.BoxGeometry(1.04,.43,1.22),glass); cabin.position.set(0,.91,-.12); cabin.castShadow=true; root.add(cabin);
  const roof=new THREE.Mesh(new THREE.BoxGeometry(.92,.08,.72),paint); roof.position.set(0,1.15,-.15); root.add(roof);
  for(const x of [-.72,.72])for(const z of [-.82,.82]){
    const wheel=new THREE.Mesh(new THREE.BoxGeometry(.25,.36,.62),rubber); wheel.position.set(x,.28,z); wheel.castShadow=true; root.add(wheel);
  }
  for(const x of [-.42,.42]){
    const head=new THREE.Mesh(new THREE.BoxGeometry(.22,.12,.08),lamp); head.position.set(x,.55,1.34); root.add(head);
  }
  if(isPlayer){
    const glow=new THREE.PointLight(0x3bdcff,1.2,5); glow.position.set(0,1.4,0); root.add(glow);
  }
  scene.add(root); return root;
}
const player=makeCar(0xe43d3d,true);
const rivals=[makeCar(0xffb13b),makeCar(0x58aaff),makeCar(0xc58cff)];
const rivalAngles=[.8,2.8,4.7];
player.position.set(0,.25,RZ+W*.55); player.rotation.y=Math.PI;

const controls={left:false,right:false,gas:false,brake:false};
document.querySelectorAll('[data-control]').forEach(btn=>{
  const key=btn.dataset.control;
  const down=e=>{e.preventDefault();controls[key]=true;btn.classList.add('down');};
  const up=e=>{e.preventDefault();controls[key]=false;btn.classList.remove('down');};
  btn.addEventListener('pointerdown',down);
  ['pointerup','pointercancel','pointerleave'].forEach(ev=>btn.addEventListener(ev,up));
});
let speed=0,started=false,time=0,laps=0,lastLap=-10,lastFrame=performance.now(),sound=true;
const $=id=>document.getElementById(id);
function startRace(){speed=0;time=0;laps=0;lastLap=-10;started=true;player.position.set(0,.25,RZ+W*.55);player.rotation.y=Math.PI;$('overlay').classList.add('hidden');}
$('start').addEventListener('click',startRace);
$('restart').addEventListener('click',()=>{startRace();});
$('sound').addEventListener('click',()=>{sound=!sound;$('sound').textContent='SOUND: '+(sound?'ON':'OFF');});
function fmt(t){const m=Math.floor(t/60),s=(t%60).toFixed(2).padStart(5,'0');return String(m).padStart(2,'0')+':'+s;}
function update(dt){
  if(started){
    time+=dt;
    if(controls.gas)speed+=17*dt;
    else if(controls.brake)speed=Math.max(0,speed-28*dt);
    else speed=Math.max(0,speed-5*dt);
    speed=Math.min(24,speed);
    const steering=(controls.left?-1:0)+(controls.right?1:0);
    player.rotation.y+=steering*1.9*Math.max(.2,Math.min(1,speed/9))*dt;
    const forward=new THREE.Vector3(Math.sin(player.rotation.y),0,Math.cos(player.rotation.y));
    player.position.addScaledVector(forward,-speed*dt);
    const norm=Math.sqrt((player.position.x/RX)**2+(player.position.z/RZ)**2);
    if(norm<.62||norm>1.3)speed=Math.max(0,speed-20*dt);
    for(let i=0;i<rivals.length;i++){
      rivalAngles[i]+=dt*(.32+i*.035);
      const a=rivalAngles[i];
      rivals[i].position.set(Math.cos(a)*RX,.25,Math.sin(a)*RZ);
      rivals[i].rotation.y=-a+Math.PI/2;
    }
    const now=time;
    if(player.position.z>RZ+W*.45&&Math.abs(player.position.x)<1.8&&speed>3&&now-lastLap>5){
      laps++;lastLap=now;
      if(laps>=3){started=false;speed=0;$('overlay').classList.remove('hidden');$('card').innerHTML='<h1>FINISH!</h1><div class="tag">RACE COMPLETE</div><p>Твоё время: '+fmt(time)+'</p><button id="start">ЕЩЁ ЗАЕЗД</button>'; $('start').addEventListener('click',startRace);}
    }
  }
  $('speed').innerHTML=String(Math.round(speed*7)).padStart(3,'0')+' <small>KM/H</small>';
  $('lap').textContent='LAP '+Math.min(laps+1,3)+' / 3';
  $('timer').textContent=fmt(time);
  // Follow camera with a smooth, slightly elevated chase offset.
  const target=new THREE.Vector3(player.position.x,0,player.position.z);
  const camOffset=new THREE.Vector3(0,25,20).applyAxisAngle(new THREE.Vector3(0,1,0),player.rotation.y);
  const desired=target.clone().add(camOffset);
  camera.position.lerp(desired,.055);
  camera.lookAt(target);
}
function animate(now){requestAnimationFrame(animate);const dt=Math.min((now-lastFrame)/1000,.04);lastFrame=now;update(dt);renderer.render(scene,camera);}
requestAnimationFrame(animate);
addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);});
