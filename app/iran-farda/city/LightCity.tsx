"use client";

import { ChangeEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Building2, Car, Eraser, Home, Leaf, Minus, Plus, RotateCcw, Save,
  Droplets, CalendarDays, Undo2, Download, Upload, School, Hospital,
  Store, Factory, Sun, Target, BriefcaseBusiness,
  Gauge, Coins, Trees, ShieldCheck
} from "lucide-react";
import styles from "./LightCity.module.css";

type Kind = "road" | "home" | "shop" | "factory" | "park" | "power" | "water" | "school" | "hospital" | "police" | "metro" | "university";
type Tool = Kind | "erase";
type Point = { x: number; y: number };
type TileMap = Record<string, Kind>;
type CitySnapshot = { tiles: TileMap; budget: number };
type Mission = { id: string; title: string; description: string; target: number; reward: number; metric: keyof CityStats };
type CityStats = {
  homes: number; shops: number; factories: number; parks: number; power: number;
  water: number; schools: number; hospitals: number; roads: number;
  population: number; jobs: number; happiness: number; health: number;
  education: number; green: number; pollution: number; electricity: number; waterSupply: number;
  police: number; metro: number; universities: number; safety: number; mobility: number; capacity: number; employmentRate: number;
};
type SaveData = { version: 4; tiles: TileMap; budget: number; month: number; tax: number; history: (TileMap | CitySnapshot)[]; completed?: string[]; residents?: number };

const SIZE = 26, TW = 52, TH = 26;
const COST: Record<Kind, number> = {
  road: 80, home: 520, shop: 780, factory: 1050, park: 260,
  power: 850, water: 620, school: 920, hospital: 1250, police: 980, metro: 1450, university: 1800,
};
const TOOL_GROUPS: { title: string; items: { id: Tool; title: string; hint: string; icon: typeof Home }[] }[] = [
  { title: "زیرساخت", items: [
    { id: "road", title: "خیابان", hint: "۸۰", icon: Car },
    { id: "power", title: "برق", hint: "۸۵۰", icon: Sun },
    { id: "water", title: "آب", hint: "۶۲۰", icon: Droplets },
  ]},
  { title: "ساختمان‌ها", items: [
    { id: "home", title: "مسکونی", hint: "۵۲۰", icon: Home },
    { id: "shop", title: "تجاری", hint: "۷۸۰", icon: Store },
    { id: "factory", title: "صنعتی", hint: "۱۰۵۰", icon: Factory },
    { id: "school", title: "مدرسه", hint: "۹۲۰", icon: School },
    { id: "hospital", title: "درمانگاه", hint: "۱۲۵۰", icon: Hospital },
    { id: "police", title: "کلانتری", hint: "۹۸۰", icon: ShieldCheck },
    { id: "university", title: "دانشگاه", hint: "۱۸۰۰", icon: School },
    { id: "metro", title: "ایستگاه مترو", hint: "۱۴۵۰", icon: Car },
    { id: "park", title: "پارک", hint: "۲۶۰", icon: Leaf },
  ]},
  { title: "مدیریت", items: [{ id: "erase", title: "پاک‌کن", hint: "رایگان", icon: Eraser }] },
];
const keyOf = (x: number, y: number) => x + "," + y;
const fa = (n: number) => Math.round(n).toLocaleString("fa-IR");

function initialCity(): TileMap {
  const map: TileMap = {};
  for (let x = 2; x < SIZE - 2; x++) map[keyOf(x, 13)] = "road";
  for (let y = 5; y < SIZE - 4; y++) map[keyOf(13, y)] = "road";
  map[keyOf(12, 12)] = "road"; map[keyOf(14, 14)] = "road";
  map[keyOf(10, 11)] = "home"; map[keyOf(16, 12)] = "home";
  map[keyOf(11, 15)] = "park"; map[keyOf(15, 15)] = "home";
  map[keyOf(12, 9)] = "power"; map[keyOf(15, 9)] = "water";
  map[keyOf(9, 13)] = "shop"; map[keyOf(17, 13)] = "school";
  return map;
}

function normalizeHistory(entries: (TileMap | CitySnapshot)[] | undefined, budget: number): CitySnapshot[] {
  return (entries || []).map((entry) => {
    const snapshot = entry as CitySnapshot;
    return snapshot.tiles && typeof snapshot.budget === "number"
      ? snapshot
      : { tiles: entry as TileMap, budget };
  });
}

function polygon(ctx: CanvasRenderingContext2D, points: Point[], fill: string, stroke?: string) {
  ctx.beginPath(); ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
  ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 0.7; ctx.stroke(); }
}

function drawBuilding(ctx: CanvasRenderingContext2D, x: number, y: number, kind: Exclude<Kind, "road">) {
  const colors: Record<Exclude<Kind, "road">, [string,string,string]> = {
    home: ["#b86f4b","#8f513b","#e6b27d"], shop: ["#528b9b","#356879","#a9d8d9"],
    factory: ["#777f86","#59636c","#b4bdc1"], park: ["#6b9b58","#4d965d","#70ad65"],
    power: ["#788c96","#536b78","#a5b8b8"], water: ["#4e8eaa","#326d8c","#8bc4d5"],
    school: ["#c59b4f","#9b7138","#f0d99c"], hospital: ["#d9e7e2","#9bbcb3","#ffffff"],
    police: ["#52769b","#355677","#b5d3e8"], metro: ["#657c8e","#405b70","#b9d1db"], university: ["#9b7952","#715438","#e4c99c"],
  };
  if (kind === "park") {
    ctx.fillStyle = "#6b9b58"; ctx.fillRect(x-1,y-14,2,14);
    ctx.beginPath(); ctx.arc(x,y-18,9,0,Math.PI*2); ctx.fillStyle="#4d965d"; ctx.fill();
    ctx.beginPath(); ctx.arc(x-5,y-15,6,0,Math.PI*2); ctx.fillStyle="#70ad65"; ctx.fill();
    return;
  }
  const [leftColor,rightColor,roofColor] = colors[kind];
  const h = kind === "factory" ? 16 : kind === "hospital" || kind === "university" ? 22 : 20;
  const w = kind === "factory" ? 26 : 22;
  const left=x-w/2,right=x+w/2,base=y-3,roof=base-h;
  polygon(ctx,[{x:left,y:base},{x:left,y:roof+7},{x,y:roof},{x,y:base+6}],leftColor);
  polygon(ctx,[{x,y:roof},{x:right,y:roof+7},{x:right,y:base},{x,y:base+6}],rightColor);
  polygon(ctx,[{x:left,y:roof+7},{x,y:roof},{x:right,y:roof+7},{x,y:roof+14}],roofColor);
  if (kind === "home" || kind === "shop" || kind === "school" || kind === "hospital" || kind === "police" || kind === "university") {
    ctx.fillStyle = kind === "hospital" ? "#d44e58" : "#f8e6c8";
    ctx.fillRect(x-3,base-12,6,7);
    if (kind === "hospital") { ctx.fillRect(x-1,base-18,2,12); ctx.fillRect(x-6,base-14,12,2); }
    if (kind === "police") { ctx.fillStyle="#e8f4ff"; ctx.fillRect(x-2,base-20,4,4); }
    if (kind === "university") { ctx.fillStyle="#f5e6bf"; ctx.fillRect(x-6,base-21,12,3); }
  }
  if (kind === "factory") {
    ctx.fillStyle="#59636c"; ctx.fillRect(x+5,roof-8,5,13);
    ctx.fillStyle="#c6d0d1"; ctx.beginPath(); ctx.arc(x+8,roof-10,4,0,Math.PI*2); ctx.fill();
  }
  if (kind === "power") { ctx.fillStyle="#f1c56d"; ctx.fillRect(x-3,roof+2,6,4); }
  if (kind === "water") { ctx.fillStyle="#d9f3f6"; ctx.fillRect(x-2,roof+1,4,5); }
  if (kind === "metro") { ctx.fillStyle="#f4d66e"; ctx.fillRect(x-5,base-8,10,5); ctx.fillStyle="#425c70"; ctx.fillRect(x-3,base-7,2,2); ctx.fillRect(x+1,base-7,2,2); }
}

function drawScene(canvas: HTMLCanvasElement, tiles: TileMap, camera: Point, zoom: number, hover: Point | null, grid: boolean) {
  const rect=canvas.getBoundingClientRect(), width=Math.max(1,rect.width), height=Math.max(1,rect.height);
  const dpr=Math.min(window.devicePixelRatio||1,1.15), pw=Math.round(width*dpr), ph=Math.round(height*dpr);
  if (canvas.width!==pw || canvas.height!==ph) { canvas.width=pw; canvas.height=ph; }
  const ctx=canvas.getContext("2d",{alpha:false}); if(!ctx)return;
  ctx.setTransform(dpr,0,0,dpr,0,0); ctx.fillStyle="#b9d6c5"; ctx.fillRect(0,0,width,height);
  ctx.save(); ctx.translate(width/2+camera.x,height/2+camera.y); ctx.scale(zoom,zoom);
  const minX=(-width/2-camera.x)/zoom-TW,maxX=(width/2-camera.x)/zoom+TW;
  const minY=(-height/2-camera.y)/zoom-TH-28,maxY=(height/2-camera.y)/zoom+TH+28;
  for(let sum=0;sum<=(SIZE-1)*2;sum++) for(let x=Math.max(0,sum-SIZE+1);x<=Math.min(SIZE-1,sum);x++){
    const y=sum-x,cx=(x-y)*TW/2,cy=(x+y)*TH/2;
    if(cx<minX||cx>maxX||cy<minY||cy>maxY)continue;
    const kind=tiles[keyOf(x,y)];
    const base=kind==="road"?"#596c70":(x+y)%2?"#91b78c":"#9bc194";
    const pts=[{x:cx,y:cy-TH/2},{x:cx+TW/2,y:cy},{x:cx,y:cy+TH/2},{x:cx-TW/2,y:cy}];
    polygon(ctx,pts,base,grid?"#709c79":undefined);
    if(kind==="road"){ctx.strokeStyle="#d8d1a9";ctx.lineWidth=1.3;ctx.setLineDash([4,5]);ctx.beginPath();ctx.moveTo(cx-15,cy);ctx.lineTo(cx+15,cy);ctx.stroke();ctx.setLineDash([]);}
    else if(kind) drawBuilding(ctx,cx,cy,kind);
    else if((x*7+y*11)%37===0){ctx.fillStyle="#6d9d63";ctx.beginPath();ctx.arc(cx,cy-2,2,0,Math.PI*2);ctx.fill();}
    if(hover&&hover.x===x&&hover.y===y)polygon(ctx,pts,"rgba(255,255,255,.25)","#fff4b0");
  }
  ctx.restore();
}

const MISSIONS: Mission[] = [
  {id:"homes",title:"محلهٔ مسکونی",description:"۵ خانه در شهر بساز",target:5,reward:1800,metric:"homes"},
  {id:"green",title:"شهر سبز",description:"۳ پارک برای شهروندان بساز",target:3,reward:1400,metric:"parks"},
  {id:"jobs",title:"اقتصاد پویا",description:"۳ مرکز اشتغال ایجاد کن",target:3,reward:2200,metric:"jobs"},
  {id:"care",title:"شهر مهربان",description:"یک مدرسه و یک درمانگاه بساز",target:2,reward:2000,metric:"schools"},
  {id:"safe",title:"محلهٔ امن",description:"یک کلانتری برای شهر بساز",target:1,reward:1200,metric:"police"},
  {id:"metro",title:"رفت‌وآمد آسان",description:"یک ایستگاه مترو بساز",target:1,reward:1600,metric:"metro"},
];

function calculateStats(tiles: TileMap, tax: number, residents: number): CityStats {
  const values=Object.values(tiles), count=(kind:Kind)=>values.filter(v=>v===kind).length;
  const homes=count("home"),shops=count("shop"),factories=count("factory"),parks=count("park");
  const power=count("power"),water=count("water"),schools=count("school"),hospitals=count("hospital"),roads=count("road");
  const police=count("police"),metro=count("metro"),universities=count("university");
  const capacity=homes*18,population=Math.min(capacity,Math.max(0,residents)),jobs=shops*22+factories*35;
  const electricity=Math.min(100,power*38),waterSupply=Math.min(100,water*42);
  const health=Math.min(100,42+hospitals*24+parks*3);
  const education=Math.min(100,38+schools*20+universities*38);
  const safety=Math.min(100,38+police*34);
  const mobility=Math.min(100,Math.min(roads*2,35)+metro*38);
  const employmentRate=population?Math.min(100,jobs/population*100):100;
  const green=Math.min(100,parks*17);
  const pollution=Math.min(100,factories*18+Math.max(0,factories-parks)*4);
  const balance=Math.min(electricity,waterSupply);
  const happiness=Math.max(8,Math.min(100,42+parks*4+schools*2+universities*3+hospitals*2+Math.min(jobs,population)*0.08+safety*0.12+mobility*0.08-pollution*0.35-Math.abs(tax-8)*2-(population?Math.max(0,55-balance)*0.22:0)-(population?Math.max(0,45-employmentRate)*0.12:0)));
  return {homes,shops,factories,parks,power,water,schools,hospitals,roads,police,metro,universities,population,capacity,jobs,employmentRate,happiness,health,education,green,pollution,electricity,waterSupply,safety,mobility};
}

function Metric({label,value,icon:Icon,suffix=""}:{label:string;value:number;icon:typeof Home;suffix?:string}) {
  return <div className={styles.metric}><span><Icon size={15}/>{label}</span><strong>{fa(value)}{suffix}</strong></div>;
}

export default function LightCity() {
  const canvasRef=useRef<HTMLCanvasElement>(null), fileRef=useRef<HTMLInputElement>(null);
  const [tiles,setTiles]=useState<TileMap>(initialCity),[tool,setTool]=useState<Tool>("road");
  const [budget,setBudget]=useState(18000),[camera,setCamera]=useState<Point>({x:0,y:-8});
  const [zoom,setZoom]=useState(1),[hover,setHover]=useState<Point|null>(null);
  const [month,setMonth]=useState(1),[tax,setTax]=useState(8),[residents,setResidents]=useState(54),[notice,setNotice]=useState("به شهر آینده خوش آمدی؛ نخستین مأموریتت را شروع کن.");
  const [history,setHistory]=useState<CitySnapshot[]>([]),[grid,setGrid]=useState(true),[activeTab,setActiveTab]=useState<"build"|"manage"|"missions">("build");
  const [completed,setCompleted]=useState<string[]>([]),[lastReport,setLastReport]=useState("شهر آمادهٔ توسعه است.");
  const drag=useRef<{x:number;y:number;cx:number;cy:number;moved:boolean}|null>(null);
  const [saved,setSaved]=useState(false),[hydrated,setHydrated]=useState(false),[viewportVersion,setViewportVersion]=useState(0);
  const stats=useMemo(()=>calculateStats(tiles,tax,residents),[tiles,tax,residents]);
  const missions=useMemo(()=>MISSIONS.map(m=>({...m,progress:m.metric==="jobs"?Math.min(m.target,Math.floor(stats.jobs/22)):m.metric==="schools"?Math.min(m.target,stats.schools+stats.hospitals):Math.min(m.target,stats[m.metric] as number),done:completed.includes(m.id)})),[stats,completed]);
  const monthlyIncome=stats.homes*105+stats.shops*260+stats.factories*390+stats.population*tax*1.5+stats.universities*85;
  const monthlyUpkeep=stats.roads*7+stats.power*85+stats.water*60+stats.schools*95+stats.hospitals*140+stats.parks*14+stats.factories*90+stats.police*110+stats.metro*125+stats.universities*180;
  const net=monthlyIncome-monthlyUpkeep;

  useEffect(()=>{
    try{
      const raw=localStorage.getItem("cultureNama.lightCity.v4") || localStorage.getItem("cultureNama.lightCity.v3") || localStorage.getItem("cultureNama.lightCity.v2");
      if(raw){const d=JSON.parse(raw) as SaveData;if((d.version===2||d.version===3||d.version===4)&&d.tiles&&typeof d.budget==="number"){setTiles(d.tiles);setBudget(d.budget);setMonth(d.month||1);setTax(d.tax??8);setResidents(typeof d.residents==="number"?d.residents:Object.values(d.tiles).filter(v=>v==="home").length*18);setHistory(normalizeHistory(d.history,d.budget));setCompleted(d.completed||[]);}}
      else {const old=localStorage.getItem("cultureNama.lightCity.v1");if(old){const d=JSON.parse(old);if(d.tiles){setTiles(d.tiles);setResidents(Object.values(d.tiles).filter((v:Kind)=>v==="home").length*18);}if(typeof d.budget==="number")setBudget(d.budget);if(d.month)setMonth(d.month);}}
    }catch{/* damaged local save: start fresh */}
    finally{setHydrated(true);}
  },[]);
  useEffect(()=>{
    if(!hydrated)return;
    try{localStorage.setItem("cultureNama.lightCity.v4",JSON.stringify({version:4,tiles,budget,month,tax,residents,history:history.slice(-20),completed} satisfies SaveData));setSaved(true);}
    catch{setSaved(false);}
  },[hydrated,tiles,budget,month,tax,residents,history,completed]);
  const render=useCallback(()=>{if(canvasRef.current)drawScene(canvasRef.current,tiles,camera,zoom,hover,grid);},[tiles,camera,zoom,hover,grid,viewportVersion]);
  useEffect(()=>{render();},[render]);
  useEffect(()=>{const handleResize=()=>setViewportVersion(v=>v+1);window.addEventListener("resize",handleResize,{passive:true});return()=>window.removeEventListener("resize",handleResize);},[]);

  const locate=(event:React.PointerEvent<HTMLCanvasElement>)=>{
    const rect=event.currentTarget.getBoundingClientRect();
    const sx=(event.clientX-rect.left-rect.width/2-camera.x)/zoom,sy=(event.clientY-rect.top-rect.height/2-camera.y)/zoom;
    const a=sx/(TW/2),b=sy/(TH/2);return{x:Math.round((a+b)/2),y:Math.round((b-a)/2)};
  };
  const remember=()=>setHistory(prev=>[...prev,{tiles,budget}].slice(-20));
  const placeAt=(point:Point)=>{
    if(point.x<0||point.y<0||point.x>=SIZE||point.y>=SIZE)return;
    const key=keyOf(point.x,point.y),current=tiles[key];
    if(tool==="erase"){if(!current)return;remember();setTiles(prev=>{const next={...prev};delete next[key];return next;});const refund=Math.floor(COST[current]*0.35);setBudget(v=>v+refund);setNotice("قطعه پاک شد؛ "+fa(refund)+" تومان از هزینه بازگشت.");return;}
    if(current){setNotice("این قطعه اشغال است؛ ابتدا آن را پاک کن.");return;}
    const cost=COST[tool as Kind];if(budget<cost){setNotice("بودجه کافی نیست؛ درآمد ماهانه را دریافت کن.");return;}
    if(tool!=="road"){
      const adjacent=[[1,0],[-1,0],[0,1],[0,-1]].some(([dx,dy])=>tiles[keyOf(point.x+dx,point.y+dy)]==="road");
      if(!adjacent){setNotice("برای ساخت بنا باید کنار آن خیابان وجود داشته باشد.");return;}
    }
    remember();setTiles(prev=>({...prev,[key]:tool as Kind}));setBudget(v=>v-cost);setNotice("ساختمان ساخته شد؛ شاخص‌های شهر به‌روز شدند.");
  };
  const onPointerDown=(e:React.PointerEvent<HTMLCanvasElement>)=>{e.currentTarget.setPointerCapture(e.pointerId);drag.current={x:e.clientX,y:e.clientY,cx:camera.x,cy:camera.y,moved:false};};
  const onPointerMove=(e:React.PointerEvent<HTMLCanvasElement>)=>{const p=locate(e),nextHover=p.x>=0&&p.y>=0&&p.x<SIZE&&p.y<SIZE?p:null;setHover(prev=>prev?.x===nextHover?.x&&prev?.y===nextHover?.y?prev:nextHover);if(!drag.current)return;const dx=e.clientX-drag.current.x,dy=e.clientY-drag.current.y;if(Math.abs(dx)+Math.abs(dy)>4)drag.current.moved=true;if(drag.current.moved)setCamera({x:drag.current.cx+dx,y:drag.current.cy+dy});};
  const onPointerUp=(e:React.PointerEvent<HTMLCanvasElement>)=>{const d=drag.current;drag.current=null;if(d&&!d.moved)placeAt(locate(e));};
  const undo=()=>{if(!history.length){setNotice("تغییری برای بازگردانی وجود ندارد.");return;}const previous=history[history.length-1];setTiles(previous.tiles);setBudget(previous.budget);setHistory(v=>v.slice(0,-1));setNotice("آخرین تغییر شهر بازگردانی شد.");};
  const nextMonth=()=>{
    const event=month%4===0?"جشنوارهٔ شهری: درآمد مراکز تجاری این ماه بیشتر شد.":stats.pollution>45?"هشدار محیط‌زیست: برای کاهش آلودگی پارک بساز.":stats.happiness>78?"خبر خوب: رضایت شهروندان بالاست و سرمایه‌گذاری افزایش یافته.":"گزارش ماهانه آماده شد؛ زیرساخت‌ها را متوازن نگه دار.";
    const bonus=month%4===0?Math.round(stats.shops*180):0;
    const vacant=Math.max(0,stats.capacity-stats.population),service=Math.min(stats.electricity,stats.waterSupply);
    const migration=vacant>0&&stats.happiness>=62&&service>=45&&stats.jobs>=stats.population*0.35?Math.min(vacant,Math.min(8,Math.max(1,Math.ceil((stats.happiness-55)/8)))):stats.happiness<35||service<20?-Math.min(stats.population,Math.min(4,Math.max(1,Math.ceil((35-stats.happiness)/10)+(service<20?1:0)))):0;
    const newResidents=Math.max(0,Math.min(stats.capacity,stats.population+migration));
    setResidents(newResidents);setBudget(v=>Math.max(0,v+net+bonus));setMonth(v=>v+1);setLastReport("درآمد "+fa(monthlyIncome+bonus)+" · هزینه "+fa(monthlyUpkeep)+" · مهاجرت "+(migration>=0?"+":"")+fa(migration)+" نفر");setNotice(migration>0?"شهروندان تازه به‌دلیل کیفیت مناسب زندگی وارد شهر شدند.":migration<0?"کاهش کیفیت خدمات باعث مهاجرت بخشی از جمعیت شد.":event);
  };
  const claim=(id:string,reward:number)=>{if(completed.includes(id))return;setCompleted(v=>[...v,id]);setBudget(v=>v+reward);setNotice("جایزهٔ مأموریت دریافت شد: "+fa(reward)+" تومان.");};
  const reset=()=>{if(!window.confirm("شهر فعلی و ذخیرهٔ آن پاک شود و از ابتدا شروع کنی؟"))return;setTiles(initialCity());setBudget(18000);setMonth(1);setTax(8);setResidents(54);setHistory([]);setCompleted([]);setCamera({x:0,y:-8});setZoom(1);setNotice("شهر تازه ساخته شد.");};
  const zoomBy=(delta:number)=>setZoom(v=>Math.max(.55,Math.min(1.7,Number((v+delta).toFixed(2)))));
  const exportCity=()=>{const data:SaveData={version:4,tiles,budget,month,tax,residents,history:history.slice(-20),completed};const blob=new Blob([JSON.stringify(data,null,2)],{type:"application/json"});const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download="iran-farda-city.json";a.click();URL.revokeObjectURL(url);setNotice("فایل پشتیبان شهر آماده شد.");};
  const importCity=(e:ChangeEvent<HTMLInputElement>)=>{const file=e.target.files?.[0];if(!file)return;const reader=new FileReader();reader.onload=()=>{try{const d=JSON.parse(String(reader.result)) as SaveData;if((d.version!==2&&d.version!==3&&d.version!==4)||!d.tiles||typeof d.budget!=="number")throw new Error("invalid");remember();setTiles(d.tiles);setBudget(d.budget);setMonth(d.month||1);setTax(d.tax??8);setResidents(typeof d.residents==="number"?d.residents:Object.values(d.tiles).filter((v:Kind)=>v==="home").length*18);setHistory((d.history||[]).map((entry:TileMap|CitySnapshot)=>"tiles" in entry?entry:{tiles:entry,budget:d.budget}));setCompleted(d.completed||[]);setNotice("شهر از فایل پشتیبان بازیابی شد.");}catch{setNotice("فایل انتخاب‌شده معتبر نیست.");}};reader.readAsText(file);e.target.value="";};
  const unlocked=missions.filter(m=>m.progress>=m.target&&!m.done).length;

  return (
    <section className={styles.shell} data-light-city="true" aria-label="شهرساز ایران آینده">
      <header className={styles.topbar}>
        <div className={styles.brand}><span className={styles.brandMark}><Building2 size={21}/></span><div><strong>ایرانِ فردا</strong><small>شهرساز هوشمند · نسخهٔ توسعه‌یافته</small></div></div>
        <div className={styles.stats}>
          <div><small>خزانه</small><strong>{fa(budget)} <i>تومان</i></strong></div>
          <div><small>جمعیت</small><strong>{fa(stats.population)} <i>نفر</i></strong></div>
          <div><small>رضایت</small><strong>{fa(stats.happiness)}٪</strong></div>
          <div><small>ماه</small><strong>{fa(month)}</strong></div>
        </div>
      </header>
      <div className={styles.citySummary}>
        <Metric label="اشتغال" value={stats.employmentRate} icon={BriefcaseBusiness} suffix="٪"/>
        <Metric label="امنیت" value={stats.safety} icon={ShieldCheck} suffix="٪"/>
        <Metric label="حمل‌ونقل" value={stats.mobility} icon={Car} suffix="٪"/>
        <Metric label="فضای سبز" value={stats.green} icon={Trees} suffix="٪"/>
        <Metric label="آلودگی" value={stats.pollution} icon={Gauge} suffix="٪"/>
        <Metric label="تراز ماهانه" value={net} icon={Coins}/>
      </div>
      <div className={styles.workspace}>
        <aside className={styles.sidebar}>
          <nav className={styles.tabs}>
            <button className={activeTab==="build"?styles.tabActive:styles.tab} onClick={()=>setActiveTab("build")}><Building2 size={15}/> ساخت</button>
            <button className={activeTab==="manage"?styles.tabActive:styles.tab} onClick={()=>setActiveTab("manage")}><Gauge size={15}/> مدیریت</button>
            <button className={activeTab==="missions"?styles.tabActive:styles.tab} onClick={()=>setActiveTab("missions")}><Target size={15}/> مأموریت{unlocked>0&&<b>{fa(unlocked)}</b>}</button>
          </nav>
          {activeTab==="build"&&<div className={styles.buildPanel}>
            {TOOL_GROUPS.map(group=><div className={styles.toolGroup} key={group.title}><h3>{group.title}</h3><div className={styles.toolGrid}>{group.items.map(item=>{const Icon=item.icon;return <button key={item.id} className={tool===item.id?styles.toolActive:styles.tool} onClick={()=>setTool(item.id)}><Icon size={17}/><span>{item.title}</span><small>{item.hint}</small></button>;})}</div></div>)}
            <p className={styles.toolTip}>برای حرکت نقشه بکش؛ برای ساخت، روی زمین کلیک کن. ساختمان‌ها باید کنار خیابان باشند.</p>
          </div>}
          {activeTab==="manage"&&<div className={styles.managePanel}>
            <h3>سیاست‌های شهری</h3><label className={styles.taxLabel}>نرخ مالیات <strong>{fa(tax)}٪</strong></label><input aria-label="نرخ مالیات" type="range" min="2" max="18" value={tax} onChange={e=>setTax(Number(e.target.value))} className={styles.range}/>
            <p className={styles.hint}>مالیات بیشتر درآمد را بالا می‌برد اما ممکن است رضایت شهروندان را کم کند.</p>
            <div className={styles.serviceRows}><span>برق‌رسانی <b>{fa(stats.electricity)}٪</b></span><div><i style={{width:stats.electricity+"%"}}/></div><span>آب‌رسانی <b>{fa(stats.waterSupply)}٪</b></span><div><i style={{width:stats.waterSupply+"%"}}/></div><span>پوشش سلامت <b>{fa(stats.health)}٪</b></span><div><i style={{width:stats.health+"%"}}/></div><span>آموزش <b>{fa(stats.education)}٪</b></span><div><i style={{width:stats.education+"%"}}/></div><span>امنیت عمومی <b>{fa(stats.safety)}٪</b></span><div><i style={{width:stats.safety+"%"}}/></div><span>حمل‌ونقل <b>{fa(stats.mobility)}٪</b></span><div><i style={{width:stats.mobility+"%"}}/></div><span>اشتغال <b>{fa(stats.employmentRate)}٪</b></span><div><i style={{width:stats.employmentRate+"%"}}/></div></div>
            <div className={styles.finance}><h4>گزارش مالی ماه</h4><span>درآمد <b>{fa(monthlyIncome)}</b></span><span>هزینه <b>{fa(monthlyUpkeep)}</b></span><span>تراز <b>{net>=0?"+":""}{fa(net)}</b></span><small>{lastReport}</small></div>
            <button className={styles.monthButton} onClick={nextMonth}><CalendarDays size={15}/> پایان ماه و دریافت درآمد</button>
          </div>}
          {activeTab==="missions"&&<div className={styles.missionPanel}><h3>مأموریت‌های شهر</h3><p className={styles.hint}>با تکمیل هدف‌ها جایزه بگیر و شهر را گسترش بده.</p>{missions.map(m=><article className={styles.mission} key={m.id}><div className={styles.missionHead}><strong>{m.title}</strong><span>{m.done?"✓":fa(m.progress)+"/"+fa(m.target)}</span></div><p>{m.description}</p><div className={styles.progress}><i style={{width:Math.min(100,m.progress/m.target*100)+"%"}}/></div><button disabled={m.done||m.progress<m.target} onClick={()=>claim(m.id,m.reward)}>{m.done?"جایزه دریافت شد":"دریافت "+fa(m.reward)+" تومان"}</button></article>)}</div>}
        </aside>
        <div className={styles.mapWrap}>
          <div className={styles.mapHud}><span><span className={styles.liveDot}/> شهر فعال · {fa(Object.keys(tiles).length)} قطعه</span><div><button aria-label="کوچک‌نمایی" onClick={()=>zoomBy(-.1)}><Minus size={15}/></button><b>{fa(zoom*100)}٪</b><button aria-label="بزرگ‌نمایی" onClick={()=>zoomBy(.1)}><Plus size={15}/></button><button aria-label="بازنشانی دید" onClick={()=>{setCamera({x:0,y:-8});setZoom(1);}}><RotateCcw size={14}/></button></div></div>
          <canvas ref={canvasRef} className={styles.canvas} data-testid="light-city-canvas" aria-label="نقشهٔ تعاملی شهر؛ برای ساخت‌وساز روی قطعات زمین کلیک کن" onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={()=>{drag.current=null;}} onPointerLeave={()=>setHover(null)}/>
          <div className={styles.mapLegend}><span><i className={styles.legendRoad}/>خیابان</span><span><i className={styles.legendHome}/>مسکونی</span><span><i className={styles.legendShop}/>تجاری</span><span><i className={styles.legendPark}/>پارک</span></div>
          <div className={styles.mapActions}><button onClick={undo} disabled={!history.length}><Undo2 size={15}/> بازگشت</button><button onClick={()=>setGrid(v=>!v)}><ShieldCheck size={15}/>{grid?"خطوط زمین روشن":"خطوط زمین خاموش"}</button></div>
        </div>
      </div>
      <footer className={styles.bottomBar}>
        <div className={styles.message}><span>●</span>{notice}<small className={styles.residentCapacity}>ظرفیت: {fa(stats.population)} / {fa(stats.capacity)}</small></div>
        <div className={styles.actions}><span className={styles.saveState}><Save size={13}/>{saved?"ذخیره شد":"ذخیره‌سازی در دسترس نیست"}</span><button onClick={exportCity}><Download size={15}/> پشتیبان‌گیری</button><button onClick={()=>fileRef.current?.click()}><Upload size={15}/> بازیابی</button><input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={importCity}/><button className={styles.resetButton} onClick={reset}>شروع دوباره</button></div>
      </footer>
      <div className={styles.footer}><span><ShieldCheck size={13}/> ذخیرهٔ خودکار روی همین دستگاه</span><span>رندر دوبعدی کم‌مصرف · بدون مدل سه‌بعدی و پردازش دائمی</span></div>
    </section>
  );
}
