import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const $ = (id) => document.getElementById(id);
const fa = (n) => Math.round(n).toLocaleString('fa-IR');
const canvas = $('cityCanvas');
const scene = new THREE.Scene();
scene.background = new THREE.Color('#a9c5bd');
scene.fog = new THREE.Fog('#a9c5bd', 70, 190);

const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 500);
camera.position.set(42, 38, 48);
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.65));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 0, 0);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.maxPolarAngle = Math.PI * 0.48;
controls.minDistance = 13;
controls.maxDistance = 105;

scene.add(new THREE.HemisphereLight('#e4f4ed', '#65766b', 2.1));
const sun = new THREE.DirectionalLight('#fff0d6', 3.2);
sun.position.set(-35, 55, 24);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
sun.shadow.camera.left = -65; sun.shadow.camera.right = 65;
sun.shadow.camera.top = 65; sun.shadow.camera.bottom = -65;
scene.add(sun);

const ground = new THREE.Mesh(new THREE.PlaneGeometry(150, 150), new THREE.MeshStandardMaterial({ color: '#91a88c', roughness: 1 }));
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

const grid = new THREE.GridHelper(140, 70, '#829b86', '#9db49a');
grid.position.y = 0.025;
grid.material.transparent = true;
grid.material.opacity = 0.25;
scene.add(grid);

const city = new THREE.Group();
scene.add(city);
const roads = new THREE.Group();
const buildings = new THREE.Group();
const parks = new THREE.Group();
city.add(roads, buildings, parks);

const roadMat = new THREE.MeshStandardMaterial({ color: '#46545a', roughness: 0.95 });
const lineMat = new THREE.MeshStandardMaterial({ color: '#d9d2b2', roughness: 0.8 });
const buildingMats = {
  home: ['#d6c6a9', '#b9c9c4', '#d2b8a0', '#9eaaa5'],
  shop: ['#6c9c9a', '#8baeb0', '#b0a18a'],
  factory: ['#8c9690', '#9b9b8c', '#788b87'],
  school: ['#d8c99e', '#c4b58f'],
  hospital: ['#d5e0dc', '#b9ceca'],
  power: ['#87999b', '#a2aaa0'],
  water: ['#91b7b2', '#b0c9bd']
};
let nextId = 1;
let activeTool = 'select';
let selectedObject = null;
let autoRotate = false;
let roadAnchor = null;
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();

function makeRoad(x1, z1, x2, z2) {
  const dx = x2 - x1, dz = z2 - z1;
  const length = Math.hypot(dx, dz);
  if (length < 1.5) return;
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.12, length), roadMat);
  mesh.position.set((x1+x2)/2, 0.08, (z1+z2)/2);
  mesh.rotation.y = Math.atan2(dx, dz);
  mesh.receiveShadow = true;
  mesh.userData = { kind: 'road', x1, z1, x2, z2 };
  roads.add(mesh);
  const dashCount = Math.max(2, Math.floor(length / 4));
  for (let i=0;i<dashCount;i++) {
    const t = (i + .5) / dashCount;
    const dash = new THREE.Mesh(new THREE.BoxGeometry(.09,.025,1.05), lineMat);
    dash.position.set(x1+dx*t,.15,z1+dz*t);
    dash.rotation.y = Math.atan2(dx,dz);
    roads.add(dash);
  }
  return mesh;
}

function addBuilding(x, z, type='home') {
  const palette = buildingMats[type] || buildingMats.home;
  const height = type === 'factory' || type === 'power' ? 4.2 + Math.random()*2 : type === 'school' || type === 'hospital' ? 3.5 + Math.random()*1.2 : type === 'water' ? 3.2 : type === 'shop' ? 4 + Math.random()*3 : 3.2 + Math.random()*5.4;
  const width = ['factory','power','school','hospital','water'].includes(type) ? 5.2 : 3.3 + Math.random()*1.3;
  const depth = ['factory','power','school','hospital','water'].includes(type) ? 4.5 : 3.2 + Math.random()*1.1;
  const group = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(width,height,depth), new THREE.MeshStandardMaterial({ color: palette[Math.floor(Math.random()*palette.length)], roughness:.8 }));
  body.position.y = height/2;
  body.castShadow = true; body.receiveShadow = true;
  group.add(body);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(width+.18,.18,depth+.18), new THREE.MeshStandardMaterial({ color:'#596a68', roughness:.9 }));
  roof.position.y = height+.07; roof.castShadow = true; group.add(roof);
  if (type !== 'factory') {
    const windowMat = new THREE.MeshStandardMaterial({ color:'#b9d9d3', emissive:'#304b4a', emissiveIntensity:.18, roughness:.3 });
    const floors = Math.max(1,Math.floor(height/1.35));
    for(let f=0;f<floors;f++) for(let side of [-1,1]) {
      const w = new THREE.Mesh(new THREE.BoxGeometry(.52,.38,.06),windowMat);
      w.position.set(side*(width/2+.012),.8+f*1.25,depth/2+.012);
      group.add(w);
    }
  } else {
    const chimney = new THREE.Mesh(new THREE.CylinderGeometry(.28,.35,2.1,8),new THREE.MeshStandardMaterial({color:'#777c76'}));
    chimney.position.set(width*.25,height+1,0); chimney.castShadow=true; group.add(chimney);
  }
  if (type === 'water') {
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(1.05,1.05,2.2,12),new THREE.MeshStandardMaterial({color:'#c0d8d0',metalness:.18,roughness:.5}));
    tank.position.set(0,height+1,0); tank.castShadow=true; group.add(tank);
  }
  group.position.set(x,0,z);
  group.userData = { id:nextId++, type, height, title: type==='home'?'ساختمان مسکونی':type==='shop'?'مرکز تجاری':'کارگاه تولیدی' };
  buildings.add(group);
  return group;
}

function addPark(x,z) {
  const group = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(5.2,.18,5.2),new THREE.MeshStandardMaterial({color:'#6e9a72'}));
  base.position.y=.1; base.receiveShadow=true; group.add(base);
  for(let i=0;i<5;i++){
    const tx=(Math.random()-.5)*3.6,tz=(Math.random()-.5)*3.6;
    const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.13,.18,1.2,6),new THREE.MeshStandardMaterial({color:'#72543d'}));
    trunk.position.set(tx,.72,tz); trunk.castShadow=true; group.add(trunk);
    const crown=new THREE.Mesh(new THREE.IcosahedronGeometry(.85+Math.random()*.25,1),new THREE.MeshStandardMaterial({color:i%2?'#477e59':'#5f9565',roughness:1}));
    crown.position.set(tx,1.75,tz); crown.castShadow=true; group.add(crown);
  }
  group.position.set(x,0,z); group.userData={id:nextId++,type:'park',title:'پارک محلی'};
  parks.add(group); return group;
}

function seedCity(){
  // Initial arterial roads and a small, deliberately light starter district.
  makeRoad(-34,0,34,0); makeRoad(0,-32,0,32); makeRoad(-25,-20,25,-20); makeRoad(-25,20,25,20);
  for(let x=-22;x<=22;x+=11) for(let z=-14;z<=14;z+=10) {
    if(Math.abs(x)<5 && Math.abs(z)<5) continue;
    addBuilding(x+(Math.random()-.5)*1.5,z+(Math.random()-.5)*1.5,Math.random()>.8?'shop':'home');
  }
  addPark(-13,10); addPark(13,-10);
}
seedCity();

const state={day:1,population:12400,happiness:72,employment:88,treasury:240,pollution:26,power:80,water:85,oil:60,industry:40,social:25,infra:30,green:15,period:1,scenario:'شهر پایدار'};
function updateUI(){
  $('population').textContent=fa(state.population);
  $('happiness').textContent=fa(state.happiness)+'٪'; $('happinessBar').style.width=state.happiness+'%';
  $('employment').textContent=fa(state.employment)+'٪'; $('employmentBar').style.width=state.employment+'%';
  $('treasury').textContent=fa(state.treasury)+' میلیارد';
  $('pollution').textContent=fa(state.pollution)+' / ۱۰۰';
  $('pollutionLabel').textContent=state.pollution>55?'نیازمند مداخله': 'در محدوده قابل‌قبول';
  $('pollutionLabel').className=state.pollution>55?'':'positive';
  $('oilVolume').textContent=fa(state.oil)+' واحد';
  $('powerCoverage').textContent=fa(state.power)+'٪';
  $('waterCoverage').textContent=fa(state.water)+'٪';
  $('oilRevenue').textContent=fa(state.oil*0.3)+' میلیارد';
  $('oilValue').textContent=fa(state.oil)+' واحد';
  $('industryValue').textContent=fa(state.industry)+'٪';
  $('socialValue').textContent=fa(state.social)+'٪';
  $('infraValue').textContent=fa(state.infra)+'٪';
  $('greenValue').textContent=fa(state.green)+'٪';
  $('clock').textContent='روز '+fa(state.day)+' · ۰۸:۰۰';
  $('scenarioName').textContent=state.scenario;
}
updateUI();

function addActivity(title,detail,tone='green'){
  const item=document.createElement('div'); item.className='activity-item';
  item.innerHTML='<i class="activity-dot '+tone+'"></i><div><b></b><small></small></div><time>اکنون</time>';
  item.querySelector('b').textContent=title; item.querySelector('small').textContent=detail;
  $('activityList').prepend(item);
  while($('activityList').children.length>4) $('activityList').lastElementChild.remove();
}
function setTool(tool){
  activeTool=tool; roadAnchor=null;
  document.querySelectorAll('.tool-btn').forEach(b=>b.classList.toggle('selected',b.dataset.tool===tool));
  const names={select:'برای مشاهده جزئیات، یک سازه را انتخاب کن.',road:'نقطه شروع و سپس نقطه پایان جاده را روی زمین انتخاب کن.',home:'برای ساخت ساختمان مسکونی روی زمین کلیک کن.',shop:'برای ساخت مرکز تجاری روی زمین کلیک کن.',factory:'برای ساخت کارگاه تولیدی روی زمین کلیک کن.',park:'برای ساخت فضای سبز روی زمین کلیک کن.',school:'برای ساخت مدرسه روی زمین کلیک کن.',hospital:'برای ساخت درمانگاه روی زمین کلیک کن.',power:'برای ساخت نیروگاه روی زمین کلیک کن.',water:'برای ساخت تصفیه‌خانه روی زمین کلیک کن.'};
  const costs={select:'—',road:'۲ میلیارد',home:'۵ میلیارد',shop:'۷ میلیارد',factory:'۱۲ میلیارد',park:'۳ میلیارد',school:'۹ میلیارد',hospital:'۱۱ میلیارد',power:'۱۸ میلیارد',water:'۱۴ میلیارد'};
  $('toolDescription').textContent=names[tool]; $('buildCost').textContent=costs[tool]; $('stageHint').textContent=names[tool];
}
document.querySelectorAll('.tool-btn').forEach(b=>b.addEventListener('click',()=>setTool(b.dataset.tool)));

function groundPoint(event){
  const rect=canvas.getBoundingClientRect();
  pointer.x=((event.clientX-rect.left)/rect.width)*2-1;
  pointer.y=-((event.clientY-rect.top)/rect.height)*2+1;
  raycaster.setFromCamera(pointer,camera);
  const hits=raycaster.intersectObject(ground);
  return hits[0]?.point || null;
}
canvas.addEventListener('pointerdown',(event)=>{
  if(event.button!==0) return;
  const p=groundPoint(event); if(!p) return;
  if(activeTool==='road'){
    if(!roadAnchor){roadAnchor=p.clone();$('stageHint').textContent='حالا نقطه پایان جاده را انتخاب کن';}
    else {makeRoad(roadAnchor.x,roadAnchor.z,p.x,p.z);roadAnchor=null;state.treasury-=2;addActivity('یک مسیر تازه ساخته شد','شبکه دسترسی شهر گسترش یافت.','blue');updateUI();}
    return;
  }
  if(['home','shop','factory','park','school','hospital','power','water'].includes(activeTool)){
    const cost={home:5,shop:7,factory:12,park:3,school:9,hospital:11,power:18,water:14}[activeTool];
    if(state.treasury<cost){$('stageHint').textContent='بودجه کافی نیست؛ سیاست‌های مالی را بازبینی کن.';return;}
    if(activeTool==='park') addPark(p.x,p.z); else addBuilding(p.x,p.z,activeTool);
    state.treasury-=cost; state.population+=activeTool==='home'?120:0;
    state.pollution=Math.max(0,Math.min(100,state.pollution+(['factory','power'].includes(activeTool)?4:activeTool==='park'?-2:0)));
    if(activeTool==='power') state.power=Math.min(100,state.power+8);
    if(activeTool==='water') state.water=Math.min(100,state.water+8);
    if(activeTool==='school') state.happiness=Math.min(98,state.happiness+1);
    if(activeTool==='hospital') state.happiness=Math.min(98,state.happiness+2);
    addActivity('ساخت‌وساز جدید',({home:'ساختمان مسکونی',shop:'مرکز تجاری',factory:'کارگاه تولیدی',park:'پارک محلی',school:'مدرسه',hospital:'درمانگاه',power:'نیروگاه',water:'تصفیه‌خانه'})[activeTool]+' به شهر اضافه شد.');
    updateUI(); return;
  }
  const pickables=[...buildings.children,...parks.children];
  const objects=[]; pickables.forEach(o=>o.traverse(c=>{if(c.isMesh)objects.push(c)}));
  const hits=raycaster.intersectObjects(objects,false);
  if(hits.length){
    let root=hits[0].object; while(root.parent && root.parent!==buildings && root.parent!==parks) root=root.parent;
    selectedObject=root;
    $('toolDescription').textContent=root.userData.title+' · شناسه '+fa(root.userData.id);
    $('buildCost').textContent='انتخاب شد';
    $('stageHint').textContent=root.userData.title+' انتخاب شد';
  }
});

function applyPeriod(){
  const allocation=state.social+state.infra+state.green;
  if(allocation>100){$('budgetNote').textContent='مجموع سهم‌های انتخاب‌شده از ۱۰۰٪ بیشتر است؛ درصدها را کاهش بده.';return;}
  const socialEffect=(state.social-20)*.16;
  const infraEffect=(state.infra-20)*.12;
  const greenEffect=(state.green-12)*.18;
  state.happiness=THREE.MathUtils.clamp(state.happiness+socialEffect+greenEffect*.5,20,98);
  state.employment=THREE.MathUtils.clamp(state.employment+infraEffect+(state.industry-40)*.025,30,99);
  state.pollution=THREE.MathUtils.clamp(state.pollution-greenEffect+(state.industry-40)*.035,3,95);
  state.population=Math.round(state.population*(1+Math.max(-.002,(state.happiness-55)*.00035)));
  const revenue=state.oil*.3+state.industry*.12;
  const expense=allocation*.22+12;
  state.treasury=Math.max(0,state.treasury+revenue-expense);
  state.day+=7;state.period++;
  $('budgetNote').textContent='سیاست‌ها اعمال شدند. اثرها در این مدل ساده‌شده، تقریبی و آموزشی‌اند.';
  addActivity('سیاست‌های دوره اجرا شد','شاخص‌های اجتماعی، اشتغال و محیط‌زیست به‌روزرسانی شدند.');
  updateUI();
}
$('applyPolicy').addEventListener('click',applyPeriod);
[['socialBudget','social'],['infraBudget','infra'],['greenBudget','green'],['oilSlider','oil'],['industrySlider','industry']].forEach(([id,key])=>{
  $(id).addEventListener('input',e=>{state[key]=Number(e.target.value);updateUI();});
});

const decisionText={
  diversify:{name:'تنوع‌بخشی اقتصادی',reaction:'در مدل فرضی، حمایت از تولید داخلی در کوتاه‌مدت هزینه بودجه‌ای دارد؛ اما در چند دوره می‌تواند وابستگی درآمدی را کمتر و اشتغال را تقویت کند.',effect:()=>{state.industry=Math.min(100,state.industry+12);state.employment=Math.min(99,state.employment+2);state.treasury=Math.max(0,state.treasury-8);}},
  infrastructure:{name:'جهش زیرساختی',reaction:'در سناریو، زیرساخت بهتر بهره‌وری و دسترسی را بالا می‌برد؛ نتیجه به کیفیت اجرا و پایداری تأمین مالی وابسته است.',effect:()=>{state.infra=Math.min(50,state.infra+8);state.treasury=Math.max(0,state.treasury-12);state.employment=Math.min(99,state.employment+1);}},
  stability:{name:'ثبات مالی',reaction:'در این مدل، کنترل هزینه‌ها فشار کوتاه‌مدت بر بودجه را کم می‌کند؛ ولی اگر سرمایه‌گذاری ضروری بیش از حد کاهش یابد، رشد آینده کند می‌شود.',effect:()=>{state.treasury+=9;state.happiness=Math.max(20,state.happiness-1);}}
};
document.querySelectorAll('.decision-btn').forEach(btn=>btn.addEventListener('click',()=>{
  document.querySelectorAll('.decision-btn').forEach(b=>b.classList.toggle('chosen',b===btn));
  const d=decisionText[btn.dataset.decision];d.effect();$('reaction').textContent=d.reaction;state.scenario=d.name;addActivity('تصمیم جدید: '+d.name,'پیامدهای فرضی به شاخص‌های مدل اعمال شد.','blue');updateUI();
}));

$('viewTop').addEventListener('click',()=>{camera.position.set(0,75,.01);controls.target.set(0,0,0);controls.update();$('viewTop').classList.add('active');$('view3d').classList.remove('active');});
$('view3d').addEventListener('click',()=>{camera.position.set(42,38,48);controls.target.set(0,0,0);controls.update();$('view3d').classList.add('active');$('viewTop').classList.remove('active');});
$('rotateBtn').addEventListener('click',()=>{autoRotate=!autoRotate;$('rotateBtn').classList.toggle('active',autoRotate);controls.autoRotate=autoRotate;controls.autoRotateSpeed=.55;});
$('saveBtn').addEventListener('click',()=>{
  const save={state:{...state},buildings:buildings.children.map(o=>({x:o.position.x,z:o.position.z,type:o.userData.type})),parks:parks.children.map(o=>({x:o.position.x,z:o.position.z})),roads:roads.children.filter(o=>o.userData.kind==='road').map(o=>({...o.userData}))};
  try{localStorage.setItem('iran-farda-city-save',JSON.stringify(save));addActivity('شهر ذخیره شد','جاده‌ها، ساختمان‌ها و شاخص‌های شهر در همین مرورگر ثبت شدند.');$('saveBtn').textContent='ذخیره شد ✓';window.setTimeout(()=>$('saveBtn').textContent='ذخیره شهر',1800);}catch{addActivity('ذخیره ناموفق بود','مرورگر اجازه ذخیره‌سازی نداد.','blue');}
});
$('loadBtn').addEventListener('click',()=>{
  try{
    const raw=localStorage.getItem('iran-farda-city-save');
    if(!raw){addActivity('ذخیره‌ای پیدا نشد','ابتدا شهر را ذخیره کن.','blue');return;}
    const saved=JSON.parse(raw);
    roads.clear();buildings.clear();parks.clear();
    (saved.roads||[]).forEach(r=>makeRoad(r.x1,r.z1,r.x2,r.z2));
    (saved.buildings||[]).forEach(b=>addBuilding(b.x,b.z,b.type));
    (saved.parks||[]).forEach(p=>addPark(p.x,p.z));
    Object.assign(state,saved.state||{});
    ['social','infra','green','oil','industry'].forEach(k=>{const ids={social:'socialBudget',infra:'infraBudget',green:'greenBudget',oil:'oilSlider',industry:'industrySlider'};$(ids[k]).value=state[k];});
    updateUI();addActivity('شهر بارگذاری شد','نسخه ذخیره‌شده با موفقیت بازیابی شد.');
  }catch{addActivity('بارگذاری انجام نشد','داده ذخیره‌شده قابل خواندن نیست.','blue');}
});
$('resetBtn').addEventListener('click',()=>{if(!confirm('سناریوی تازه آغاز شود؟ تغییرات ذخیره‌نشده از بین می‌روند.'))return;location.reload();});

function resize(){
  const w=canvas.clientWidth,h=canvas.clientHeight;
  if(!w||!h)return;
  camera.aspect=w/h;camera.updateProjectionMatrix();renderer.setSize(w,h,false);
}
const observer=new ResizeObserver(resize);observer.observe(canvas);resize();
const clock=new THREE.Clock();
function animate(){requestAnimationFrame(animate);const dt=Math.min(clock.getDelta(),.05);controls.update();renderer.render(scene,camera);}
animate();
