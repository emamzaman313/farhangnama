"use client";

import { ChangeEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Building2, Car, Eraser, Home, Leaf, Minus, Plus, RotateCcw, Save,
  Droplets, CalendarDays, Undo2, Download, Upload, School, Hospital,
  Store, Factory, Sun, Target, BriefcaseBusiness,
  Gauge, Coins, Trees, ShieldCheck, Crown, Castle, Landmark, Hotel, BookOpen, Trophy
} from "lucide-react";
import styles from "./LightCity.module.css";

type Kind = "road" | "home" | "shop" | "factory" | "park" | "power" | "water" | "school" | "hospital" | "police" | "metro" | "university" | "palace" | "castle" | "mosque" | "tower" | "museum" | "stadium" | "library" | "hotel";
type Tool = Kind | "erase";
type Point = { x: number; y: number };
type TileMap = Record<string, Kind>;
type CitySnapshot = { tiles: TileMap; budget: number; workforce?: Record<string, number> };
type Mission = { id: string; title: string; description: string; target: number; reward: number; metric: keyof CityStats };
type CityStats = {
  homes: number; shops: number; factories: number; parks: number; power: number;
  water: number; schools: number; hospitals: number; roads: number;
  population: number; jobs: number; happiness: number; health: number;
  education: number; green: number; pollution: number; electricity: number; waterSupply: number;
  police: number; metro: number; universities: number; safety: number; mobility: number; capacity: number; employmentRate: number; workers: number; culture: number; tourism: number; recreation: number; industrialOutput: number;
};
type SaveData = { version: 2 | 3 | 4; tiles: TileMap; budget: number; month: number; tax: number; history: (TileMap | CitySnapshot)[]; completed?: string[]; residents?: number; workforce?: Record<string, number> };

const SIZE = 26, TW = 52, TH = 26;
const JOB_CAPACITY: Partial<Record<Kind, number>> = { home:0, shop:18, factory:28, school:12, hospital:18, police:14, metro:16, university:32, palace:20, castle:10, mosque:8, tower:24, museum:14, stadium:22, library:10, hotel:20, park:4, power:8, water:6 };
const JOB_WAGE = 28;
const HIRE_COST = 90;
const BUILDING_FUNCTIONS: Record<Kind,string> = {road:"اتصال محله‌ها و دسترسی شهری",home:"افزایش ظرفیت جمعیت شهر",shop:"تجارت، درآمد و اشتغال",factory:"تولید کالا و اشتغال صنعتی",park:"افزایش فضای سبز و سلامت",power:"تأمین برق شهر با نیروی متخصص",water:"تأمین آب سالم با نیروی متخصص",school:"آموزش پایه و ارتقای سواد",hospital:"درمان و افزایش سلامت عمومی",police:"افزایش امنیت محله",metro:"افزایش سرعت جابه‌جایی شهروندان",university:"آموزش عالی و نیروی متخصص",palace:"افزایش اعتبار و گردشگری شهر",castle:"جاذبهٔ تاریخی و گردشگری",mosque:"تقویت فرهنگ و هویت محله",tower:"ایجاد ظرفیت شغلی اداری",museum:"فرهنگ، بازدیدکننده و گردشگری",stadium:"تفریح، رویداد و نشاط شهری",library:"کتاب، مطالعه و آموزش",hotel:"اقامت گردشگران و درآمد خدمات"};
const BUILDING_LABELS: Record<Kind,string> = {road:"خیابان",home:"خانه",shop:"مرکز تجاری",factory:"کارخانه",park:"پارک",power:"نیروگاه",water:"تصفیه‌خانه",school:"مدرسه",hospital:"بیمارستان",police:"کلانتری",metro:"ایستگاه مترو",university:"دانشگاه",palace:"کاخ سلطنتی",castle:"قلعه",mosque:"مسجد جامع",tower:"برج بلند",museum:"موزه",stadium:"ورزشگاه",library:"کتابخانه",hotel:"هتل بزرگ"};
const COST: Record<Kind, number> = {
  road: 80, home: 520, shop: 780, factory: 1050, park: 260,
  power: 850, water: 620, school: 920, hospital: 1250, police: 980, metro: 1450, university: 1800,
  palace: 4200, castle: 3600, mosque: 2800, tower: 3100, museum: 2600, stadium: 3900, library: 2100, hotel: 2400,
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
  { title: "بناهای شاخص", items: [
    { id: "palace", title: "کاخ سلطنتی", hint: "۴۲۰۰", icon: Crown },
    { id: "castle", title: "قلعه", hint: "۳۶۰۰", icon: Castle },
    { id: "mosque", title: "مسجد جامع", hint: "۲۸۰۰", icon: Landmark },
    { id: "tower", title: "برج بلند", hint: "۳۱۰۰", icon: Building2 },
    { id: "museum", title: "موزه", hint: "۲۶۰۰", icon: Landmark },
    { id: "stadium", title: "ورزشگاه", hint: "۳۹۰۰", icon: Trophy },
    { id: "library", title: "کتابخانه", hint: "۲۱۰۰", icon: BookOpen },
    { id: "hotel", title: "هتل بزرگ", hint: "۲۴۰۰", icon: Hotel },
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
  map[keyOf(12, 11)] = "palace"; map[keyOf(14, 10)] = "mosque"; map[keyOf(12, 15)] = "tower"; map[keyOf(14, 16)] = "castle";
  return map;
}

function starterWorkforce(tiles: TileMap): Record<string,number> { const staff:Record<string,number>={}; for(const [key,kind] of Object.entries(tiles)){const cap=JOB_CAPACITY[kind]||0;if(cap>0)staff[key]=Math.min(2,cap);} return staff; }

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

function drawBuilding(ctx: CanvasRenderingContext2D, x: number, y: number, kind: Exclude<Kind, "road">, zoom: number, time: number, workers: number, quality: number) {
  const colors: Record<Exclude<Kind, "road">, [string,string,string]> = {
    home:["#b86f4b","#8f513b","#e6b27d"],shop:["#528b9b","#356879","#a9d8d9"],factory:["#777f86","#59636c","#b4bdc1"],
    park:["#6b9b58","#4d965d","#70ad65"],power:["#788c96","#536b78","#a5b8b8"],water:["#4e8eaa","#326d8c","#8bc4d5"],
    school:["#c59b4f","#9b7138","#f0d99c"],hospital:["#d9e7e2","#9bbcb3","#ffffff"],police:["#52769b","#355677","#b5d3e8"],
    metro:["#657c8e","#405b70","#b9d1db"],university:["#9b7952","#715438","#e4c99c"],palace:["#d9b66f","#a98045","#f4dda1"],
    castle:["#8b8172","#62594f","#c6b99f"],mosque:["#65a99b","#367d76","#d8c68b"],tower:["#6e9fb0","#3f7188","#b9d9df"],
    museum:["#c8b38a","#9a805e","#ead9b5"],stadium:["#648c65","#426b4b","#d8e6c6"],library:["#9c795d","#70513d","#dfc49a"],hotel:["#8b9db1","#5a708c","#d6e0e9"],
  };
  ctx.save();
  ctx.fillStyle="rgba(34,66,47,.18)";ctx.beginPath();ctx.ellipse(x+2,y+2,18,7,0,0,Math.PI*2);ctx.fill();
  if(kind==="park"){
    for(let i=0;i<3;i++){const tx=x+(i-1)*10,ty=y-13-(i===1?4:0);ctx.fillStyle="#76583d";ctx.fillRect(tx-1,ty,3,13);ctx.beginPath();ctx.arc(tx,ty-5,7,0,Math.PI*2);ctx.fillStyle=i===1?"#3f8552":"#69a765";ctx.fill();ctx.beginPath();ctx.arc(tx-3,ty-7,3,0,Math.PI*2);ctx.fillStyle="#91c47a";ctx.fill();}
    ctx.restore();return;
  }
  const [leftColor,rightColor,roofColor]=colors[kind];
  const base=y-3,detail=quality>=2&&zoom>=1.18,ultra=quality>=5&&zoom>=1.72,superDetail=quality>=8&&zoom>=2.45;
  const block=(cx:number,cy:number,w:number,h:number,l:string,r:string,top:string)=>{
    polygon(ctx,[{x:cx-w/2,y:cy},{x:cx-w/2,y:cy-h},{x:cx,y:cy-h-7},{x:cx,y:cy+6}],l,"rgba(42,49,39,.32)");
    polygon(ctx,[{x:cx,y:cy-h-7},{x:cx+w/2,y:cy-h},{x:cx+w/2,y:cy},{x:cx,y:cy+6}],r,"rgba(42,49,39,.38)");
    polygon(ctx,[{x:cx-w/2,y:cy-h},{x:cx,y:cy-h-7},{x:cx+w/2,y:cy-h},{x:cx,y:cy-h+7}],top,"rgba(255,246,216,.55)");
  };
  if(kind==="palace"){
    block(x,y-2,38,19,"#c49b58","#9d7542","#f2d89b");block(x,y-8,19,31,"#dfbd78","#b58c50","#fff0c0");
    block(x-14,y-1,10,14,"#d4ad68","#a67c46","#f4dda1");block(x+14,y-1,10,14,"#d4ad68","#a67c46","#f4dda1");
    ctx.fillStyle="#8d6035";ctx.fillRect(x-2,base-13,4,10);ctx.fillStyle="#f8e9bd";
    for(let i=-2;i<=2;i++){ctx.fillRect(x+i*6-1,base-17,2,7);ctx.fillRect(x+i*6-1,base-8,2,5);}
    ctx.fillStyle="#d7a943";ctx.beginPath();ctx.arc(x,y-43,8,Math.PI,0);ctx.fill();ctx.fillRect(x-8,y-43,16,3);
    ctx.fillStyle="#f7e4a5";ctx.fillRect(x-1,y-53,2,10);ctx.beginPath();ctx.arc(x,y-54,2,0,Math.PI*2);ctx.fill();
    ctx.fillStyle="#d6b36d";ctx.fillRect(x-22,base+2,44,2);
  } else if(kind==="castle"){
    block(x,y-2,34,19,"#8a8072","#625a51","#b7aa91");
    for(const side of [-1,1]){const tx=x+side*15;block(tx,y-12,11,25,"#a79a83","#746858","#d1c1a0");ctx.fillStyle="#c6b99f";for(let j=-1;j<=1;j++)ctx.fillRect(tx+j*4-1,y-43,2,5);ctx.fillStyle="#6a5d50";ctx.fillRect(tx-2,y-22,4,7);}
    ctx.fillStyle="#443c35";ctx.fillRect(x-4,base-13,8,13);ctx.fillStyle="#d4c19b";ctx.fillRect(x-1,base-17,2,4);
    if(detail){ctx.strokeStyle="#d4c4a4";ctx.lineWidth=1;for(let i=-12;i<=12;i+=6){ctx.beginPath();ctx.moveTo(x+i,y-17);ctx.lineTo(x+i,y-7);ctx.stroke();}}
  } else if(kind==="mosque"){
    block(x,y-2,30,17,"#5da194","#357b74","#d8c68b");
    ctx.fillStyle="#e8d6a0";ctx.beginPath();ctx.ellipse(x,y-29,11,13,0,Math.PI,Math.PI*2);ctx.fill();ctx.fillRect(x-11,y-29,22,3);
    for(const side of [-1,1]){const tx=x+side*18;ctx.fillStyle="#d5bd80";ctx.fillRect(tx-2,y-34,4,32);ctx.fillStyle="#4b8f82";ctx.beginPath();ctx.moveTo(tx-4,y-34);ctx.lineTo(tx,y-43);ctx.lineTo(tx+4,y-34);ctx.fill();ctx.fillStyle="#f1dfaa";ctx.fillRect(tx-4,y-24,8,2);}
    ctx.fillStyle="#f2e7c9";ctx.fillRect(x-2,base-12,4,12);
  } else if(kind==="tower"||kind==="hotel"){
    const h=kind==="tower"?51:43,w=kind==="tower"?22:25;block(x,y-2,w,h,leftColor,rightColor,roofColor);
    ctx.fillStyle="#d9eaf0";for(let row=0;row<5;row++)for(let col=0;col<2;col++){ctx.fillRect(x-w/2+3+col*7,base-h+7+row*8,4,5);ctx.fillRect(x+3+col*7,base-h+7+row*8,4,5);}
    if(kind==="tower"){ctx.fillStyle="#e4d8a8";ctx.fillRect(x-1,base-h-13,2,13);ctx.beginPath();ctx.arc(x,base-h-14,2,0,Math.PI*2);ctx.fill();}
    if(kind==="hotel"){ctx.fillStyle="#f4d28a";ctx.fillRect(x-4,base-h-2,8,3);}
  } else if(kind==="stadium"){
    ctx.fillStyle="#8b9e83";ctx.beginPath();ctx.ellipse(x,y-11,20,12,0,0,Math.PI*2);ctx.fill();
    ctx.fillStyle="#d9e3cb";ctx.beginPath();ctx.ellipse(x,y-14,17,9,0,0,Math.PI*2);ctx.fill();
    ctx.fillStyle="#4b9b63";ctx.beginPath();ctx.ellipse(x,y-15,12,6,0,0,Math.PI*2);ctx.fill();
    ctx.fillStyle="#d9e8ca";ctx.fillRect(x-1,y-18,2,6);ctx.fillRect(x-5,y-15,10,1);
    ctx.strokeStyle="#b9c9b0";ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(x,y-11,20,12,0,Math.PI,Math.PI*2);ctx.stroke();
  } else {
    const h=kind==="factory"?17:kind==="university"||kind==="hospital"||kind==="museum"||kind==="library"?24:20;
    const w=kind==="factory"?27:kind==="museum"||kind==="library"?28:22;block(x,base,w,h,leftColor,rightColor,roofColor);
    if(kind==="museum"||kind==="library"||kind==="university"){
      ctx.fillStyle="#f2e4c7";ctx.fillRect(x-w/2+2,base-h-1,w-4,3);
      for(let i=-2;i<=2;i++){ctx.fillStyle="#f4e8cd";ctx.fillRect(x+i*5-1,base-h+3,2,h-4);}
      ctx.fillStyle="#745a42";ctx.fillRect(x-3,base-11,6,11);
      if(kind==="museum")polygon(ctx,[{x:x-w/2,y:base-h},{x,y:base-h-10},{x:x+w/2,y:base-h}],"#ead8b2");
    } else {
      if(kind==="home"||kind==="shop"||kind==="school"||kind==="hospital"||kind==="police"){
        ctx.fillStyle=kind==="hospital"?"#d44e58":"#f8e6c8";ctx.fillRect(x-3,base-12,6,7);
        if(kind==="hospital"){ctx.fillRect(x-1,base-18,2,12);ctx.fillRect(x-6,base-14,12,2);}
        if(kind==="police"){ctx.fillStyle="#e8f4ff";ctx.fillRect(x-2,base-20,4,4);}
      }
      if(kind==="factory"){ctx.fillStyle="#59636c";ctx.fillRect(x+5,base-h-13,5,15);ctx.fillStyle="#c6d0d1";ctx.beginPath();ctx.arc(x+8,base-h-15,4,0,Math.PI*2);ctx.fill();}
      if(kind==="power"){ctx.fillStyle="#f1c56d";ctx.fillRect(x-3,base-h+2,6,4);}
      if(kind==="water"){ctx.fillStyle="#d9f3f6";ctx.fillRect(x-2,base-h+1,4,5);}
      if(kind==="metro"){ctx.fillStyle="#f4d66e";ctx.fillRect(x-5,base-8,10,5);ctx.fillStyle="#425c70";ctx.fillRect(x-3,base-7,2,2);ctx.fillRect(x+1,base-7,2,2);}
    }
  }
  if(detail){
    if(kind==="palace"){ctx.strokeStyle="#f8e6b2";ctx.lineWidth=1;for(let i=-2;i<=2;i++){const px=x+i*7;ctx.beginPath();ctx.moveTo(px,base-5);ctx.lineTo(px,base-15);ctx.stroke();ctx.beginPath();ctx.arc(px,base-15,2.2,Math.PI,0);ctx.stroke();}ctx.strokeStyle="#bd914e";ctx.beginPath();ctx.moveTo(x-17,base-23);ctx.lineTo(x+17,base-23);ctx.stroke();}
    if(kind==="mosque"){ctx.strokeStyle="#f1dfaa";ctx.lineWidth=.8;for(let i=-2;i<=2;i++){ctx.beginPath();ctx.moveTo(x+i*3,y-21);ctx.lineTo(x+i*3*.35,y-38);ctx.stroke();}ctx.fillStyle="#f6e5b7";ctx.fillRect(x-2,y-31,4,2);}
    if(kind==="castle"){ctx.strokeStyle="#d8cbb1";ctx.lineWidth=.7;for(let i=-2;i<=2;i++){ctx.beginPath();ctx.moveTo(x+i*5,base-5);ctx.lineTo(x+i*5,base-14);ctx.stroke();}}
    if(kind==="tower"||kind==="hotel"){ctx.strokeStyle="rgba(255,255,255,.55)";ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(x-7,base-34);ctx.lineTo(x-7,base-7);ctx.stroke();ctx.beginPath();ctx.moveTo(x+6,base-34);ctx.lineTo(x+6,base-7);ctx.stroke();}
    ctx.save();ctx.globalAlpha=.88;ctx.fillStyle="#fff0c9";const rows=ultra?4:2;
    for(let row=0;row<rows;row++){const yy=base-7-row*6;for(let col=0;col<3;col++){const xx=x-9+col*7;if(yy>base-38)ctx.fillRect(xx,yy,2.4,3.2);}}
    ctx.restore();ctx.strokeStyle="rgba(255,244,210,.62)";ctx.lineWidth=.65;ctx.beginPath();ctx.moveTo(x-12,base+1);ctx.lineTo(x+12,base+1);ctx.stroke();
  }
  if(superDetail){ctx.strokeStyle="rgba(255,242,205,.5)";ctx.lineWidth=.55;for(let row=0;row<4;row++){ctx.beginPath();ctx.moveTo(x-10,base-5-row*6);ctx.lineTo(x+10,base-5-row*6);ctx.stroke();}ctx.fillStyle="#f5e5bb";for(let i=-2;i<=2;i++){ctx.beginPath();ctx.arc(x+i*4,base-2,1,0,Math.PI*2);ctx.fill();}}
  if(quality>=2&&workers>0){for(let i=0;i<Math.min(quality>=7?3:1,workers);i++){const step=time/260+i*2.1,px=x-10+i*9+Math.sin(step)*2,py=base+5+Math.cos(step)*1.5;ctx.fillStyle=i%2?"#365f7d":"#a54f3b";ctx.beginPath();ctx.arc(px,py-5,1.8,0,Math.PI*2);ctx.fill();ctx.strokeStyle=i%2?"#365f7d":"#a54f3b";ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(px,py-3);ctx.lineTo(px,py+1);ctx.moveTo(px,py-1);ctx.lineTo(px-2,py+1);ctx.moveTo(px,py-1);ctx.lineTo(px+2,py+1);ctx.stroke();}}
  if(ultra){ctx.fillStyle="#f4d58c";ctx.fillRect(x-1,base-2,2,2);ctx.strokeStyle="rgba(255,255,255,.55)";ctx.lineWidth=.55;for(let i=-1;i<=1;i++){ctx.beginPath();ctx.moveTo(x+i*6,base-3);ctx.lineTo(x+i*6,base-7);ctx.stroke();}}
  if(quality>=4){
    /* architectural plinth, material joints and warm facade bounce */
    ctx.save();
    ctx.strokeStyle="rgba(255,239,197,.42)";ctx.lineWidth=.8;
    ctx.beginPath();ctx.moveTo(x-12,base+2);ctx.lineTo(x,base+8);ctx.lineTo(x+12,base+2);ctx.stroke();
    ctx.strokeStyle="rgba(35,47,39,.2)";ctx.beginPath();ctx.moveTo(x-12,base+4);ctx.lineTo(x,base+10);ctx.lineTo(x+12,base+4);ctx.stroke();
    if(zoom>=1.45&&kind!=="park"&&kind!=="stadium"){
      const facadeKinds:Kind[]=["home","shop","factory","school","hospital","police","university","tower","museum","library","hotel"];
      if(facadeKinds.includes(kind)){
        ctx.fillStyle="rgba(255,238,194,.72)";
        for(let row=0;row<3;row++)for(let col=0;col<2;col++){
          const wx=x-8+col*11,wy=base-8-row*7;
          if(wy>base-34){ctx.fillRect(wx,wy,3.2,4.2);ctx.fillStyle="rgba(49,67,61,.38)";ctx.fillRect(wx+1.4,wy,0.65,4.2);ctx.fillStyle="rgba(255,238,194,.72)";}
        }
      }
      if(kind==="mosque"||kind==="palace"||kind==="museum"||kind==="university"){
        ctx.strokeStyle="rgba(247,224,170,.62)";ctx.lineWidth=.85;
        for(let col=-2;col<=2;col++){const ax=x+col*5;ctx.beginPath();ctx.moveTo(ax,base-3);ctx.lineTo(ax,base-9);ctx.quadraticCurveTo(ax,base-13,ax+2,base-9);ctx.stroke();}
      }
    }
    if(quality>=8&&zoom>=2.1){
      ctx.globalAlpha=.35;ctx.strokeStyle="#fff0c8";ctx.lineWidth=.55;
      for(let row=0;row<3;row++){ctx.beginPath();ctx.moveTo(x-10,base-4-row*6);ctx.lineTo(x+10,base-4-row*6);ctx.stroke();}
      ctx.globalAlpha=1;
    }
    ctx.restore();
  }
  const pulse=(Math.sin(time/420+x*.18+y*.12)+1)/2;
  if(quality>=3&&kind==="factory"){for(let i=0;i<3;i++){const drift=(time/950+i*13)%22;ctx.globalAlpha=.22+(1-drift/22)*.22;ctx.fillStyle="#f5f8f3";ctx.beginPath();ctx.arc(x+8+i*2,base-34-drift,2+drift*.12,0,Math.PI*2);ctx.fill();}ctx.globalAlpha=1;}
  if(quality>=4&&(kind==="palace"||kind==="castle")){const fx=x+22,fy=base-37;ctx.strokeStyle="#76512f";ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(fx,fy+13);ctx.lineTo(fx,fy-3);ctx.stroke();ctx.fillStyle=kind==="palace"?"#b64036":"#385d80";ctx.beginPath();ctx.moveTo(fx,fy-3);ctx.quadraticCurveTo(fx+7,fy-7+Math.sin(time/260)*2,fx+13,fy-2);ctx.lineTo(fx+10,fy+4);ctx.quadraticCurveTo(fx+5,fy+1+Math.sin(time/260)*2,fx,fy+3);ctx.fill();}
  if(quality>=6&&kind==="mosque"){ctx.globalAlpha=.12+pulse*.12;ctx.fillStyle="#fff3c2";ctx.beginPath();ctx.ellipse(x,y-29,13,15,0,Math.PI,Math.PI*2);ctx.fill();ctx.globalAlpha=1;}
  if(quality>=5&&(kind==="tower"||kind==="hotel")){ctx.fillStyle=pulse>.65?"#fff0a5":"#d9eaf0";ctx.globalAlpha=.5+pulse*.5;ctx.fillRect(x-7,base-29,3,4);ctx.fillRect(x+4,base-21,3,4);ctx.globalAlpha=1;}
  ctx.restore();
}

function drawScene(canvas: HTMLCanvasElement, tiles: TileMap, camera: Point, zoom: number, hover: Point | null, grid: boolean, time: number, workforce: Record<string,number>, selectedBuilding: string | null, quality: number) {
  const rect=canvas.getBoundingClientRect(), width=Math.max(1,rect.width), height=Math.max(1,rect.height);
  const dpr=Math.min(window.devicePixelRatio||1,0.82+quality*0.058), pw=Math.round(width*dpr), ph=Math.round(height*dpr);
  if (canvas.width!==pw || canvas.height!==ph) { canvas.width=pw; canvas.height=ph; }
  const ctx=canvas.getContext("2d",{alpha:false}); if(!ctx)return;
  ctx.setTransform(dpr,0,0,dpr,0,0);
  const sky=ctx.createLinearGradient(0,0,0,height);sky.addColorStop(0,"#a9c8bd");sky.addColorStop(.52,"#c4d7bd");sky.addColorStop(1,"#d7d8b8");ctx.fillStyle=sky;ctx.fillRect(0,0,width,height);
  const haze=ctx.createRadialGradient(width*.52,height*.38,10,width*.52,height*.38,Math.max(width,height)*.72);haze.addColorStop(0,"rgba(255,244,208,.16)");haze.addColorStop(1,"rgba(18,53,43,.12)");ctx.fillStyle=haze;ctx.fillRect(0,0,width,height);
  ctx.save(); ctx.translate(width/2+camera.x,height/2+camera.y); ctx.scale(zoom,zoom);
  const minX=(-width/2-camera.x)/zoom-TW,maxX=(width/2-camera.x)/zoom+TW;
  const minY=(-height/2-camera.y)/zoom-TH-70,maxY=(height/2-camera.y)/zoom+TH+70;
  for(let sum=0;sum<=(SIZE-1)*2;sum++) for(let x=Math.max(0,sum-SIZE+1);x<=Math.min(SIZE-1,sum);x++){
    const y=sum-x,cx=(x-y)*TW/2,cy=(x+y)*TH/2;
    if(cx<minX||cx>maxX||cy<minY||cy>maxY)continue;
    const kind=tiles[keyOf(x,y)];
    const base=kind==="road"?"#4d6263":(x+y)%2?"#86ad83":"#91b78a";
    const pts=[{x:cx,y:cy-TH/2},{x:cx+TW/2,y:cy},{x:cx,y:cy+TH/2},{x:cx-TW/2,y:cy}];
    polygon(ctx,pts,base,grid?"rgba(45,91,67,.34)":undefined);
    if(kind==="road"){
      ctx.strokeStyle="rgba(226,220,184,.68)";ctx.lineWidth=2.2;ctx.beginPath();ctx.moveTo(cx-24,cy);ctx.lineTo(cx,cy+12);ctx.lineTo(cx+24,cy);ctx.stroke();
      ctx.strokeStyle="rgba(20,43,43,.25)";ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(cx-24,cy+2);ctx.lineTo(cx,cy+14);ctx.lineTo(cx+24,cy+2);ctx.stroke();
      ctx.strokeStyle="#e9dfb8";ctx.lineWidth=1.15;ctx.setLineDash([4,5]);ctx.lineDashOffset=quality>=3?-(time/90)%9:0;ctx.beginPath();ctx.moveTo(cx-15,cy);ctx.lineTo(cx+15,cy);ctx.stroke();ctx.setLineDash([]);ctx.lineDashOffset=0;
      if(quality>=3){ctx.fillStyle="#ffe7a2";ctx.beginPath();ctx.arc(cx+Math.sin(time/500+x)*9,cy,1.35,0,Math.PI*2);ctx.fill();}
      if(quality>=6&&((x*3+y*5)%4===0)){const travel=(time/950+x*17+y*11)%34-17,dir=((x+y)%2)?1:-1;ctx.save();ctx.translate(cx+travel,cy+dir*2);ctx.rotate(dir*.08);ctx.fillStyle="rgba(8,27,27,.28)";ctx.beginPath();ctx.ellipse(1,3,5,2,0,0,Math.PI*2);ctx.fill();ctx.fillStyle=(x+y)%3===0?"#d5a35b":(x+y)%3===1?"#dce4dc":"#6c8c91";ctx.beginPath();ctx.roundRect(-4,-2,8,4,1.2);ctx.fill();ctx.fillStyle="#fff0b9";ctx.fillRect(-3,-1,2,1);ctx.fillRect(2,-1,1,1);ctx.restore();}
    } else {
      if(quality>=3){ctx.save();ctx.globalAlpha=.12;ctx.strokeStyle="#f5f0d7";ctx.lineWidth=.65;ctx.beginPath();ctx.moveTo(cx-13,cy);ctx.lineTo(cx,cy+6.5);ctx.lineTo(cx+13,cy);ctx.stroke();ctx.restore();}
      if(kind) drawBuilding(ctx,cx,cy,kind,zoom,time,workforce[keyOf(x,y)]||0,quality);
      else {const seed=(x*17+y*31)%13;if(seed===0||seed===4){ctx.fillStyle=seed===0?"#477d55":"#67985c";ctx.beginPath();ctx.arc(cx+(seed-5)*1.1,cy-3,2.1,0,Math.PI*2);ctx.fill();ctx.fillStyle="#b4c982";ctx.beginPath();ctx.arc(cx+(seed-5)*1.1-1,cy-4,.8,0,Math.PI*2);ctx.fill();}if(quality>=7&&(x*11+y*7)%29===0){ctx.strokeStyle="rgba(238,222,174,.55)";ctx.lineWidth=.8;ctx.beginPath();ctx.moveTo(cx-4,cy);ctx.lineTo(cx,cy-2);ctx.lineTo(cx+4,cy);ctx.stroke();}}
    }
    if(selectedBuilding===keyOf(x,y))polygon(ctx,pts,"rgba(255,210,90,.18)","#f0b83f");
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

function calculateStats(tiles: TileMap, tax: number, residents: number, workforce: Record<string, number>): CityStats {
  const values=Object.values(tiles), count=(kind:Kind)=>values.filter(v=>v===kind).length;
  const homes=count("home"),shops=count("shop"),factories=count("factory"),parks=count("park");
  const power=count("power"),water=count("water"),schools=count("school"),hospitals=count("hospital"),roads=count("road");
  const police=count("police"),metro=count("metro"),universities=count("university");
  const capacity=homes*18,population=Math.min(capacity,Math.max(0,residents)),jobs=values.reduce((sum,kind)=>sum+(JOB_CAPACITY[kind]||0),0);
  const workers=Object.entries(workforce).reduce((sum,[key,value])=>sum+Math.min(Math.max(0,value),JOB_CAPACITY[tiles[key]]||0),0);
  const staffed=(kind:Kind)=>Object.entries(workforce).reduce((sum,[key,value])=>sum+(tiles[key]===kind?Math.min(Math.max(0,value),JOB_CAPACITY[kind]||0):0),0);
  const electricity=Math.min(100,power*38*(power?Math.min(1,staffed("power")/(power*8)):0)),waterSupply=Math.min(100,water*42*(water?Math.min(1,staffed("water")/(water*6)):0));
  const health=Math.min(100,42+hospitals*24*(hospitals?Math.min(1,staffed("hospital")/(hospitals*18)):0)+parks*3);
  const education=Math.min(100,38+schools*20*(schools?Math.min(1,staffed("school")/(schools*12)):0)+universities*38*(universities?Math.min(1,staffed("university")/(universities*32)):0)+count("library")*12*(count("library")?Math.min(1,staffed("library")/(count("library")*10)):0));
  const safety=Math.min(100,38+police*34*(police?Math.min(1,staffed("police")/(police*14)):0));
  const mobility=Math.min(100,Math.min(roads*2,35)+metro*38*(metro?Math.min(1,staffed("metro")/(metro*16)):0));
  const culture=Math.min(100,count("mosque")*10*(count("mosque")?Math.min(1,staffed("mosque")/(count("mosque")*8)):0)+count("palace")*8*(count("palace")?Math.min(1,staffed("palace")/(count("palace")*20)):0)+count("castle")*6*(count("castle")?Math.min(1,staffed("castle")/(count("castle")*10)):0)+count("museum")*18*(count("museum")?Math.min(1,staffed("museum")/(count("museum")*14)):0)+count("library")*14*(count("library")?Math.min(1,staffed("library")/(count("library")*10)):0)+universities*12*(universities?Math.min(1,staffed("university")/(universities*32)):0));
  const tourism=Math.min(100,count("palace")*16*(count("palace")?Math.min(1,staffed("palace")/(count("palace")*20)):0)+count("castle")*12*(count("castle")?Math.min(1,staffed("castle")/(count("castle")*10)):0)+count("museum")*18*(count("museum")?Math.min(1,staffed("museum")/(count("museum")*14)):0)+count("stadium")*12*(count("stadium")?Math.min(1,staffed("stadium")/(count("stadium")*22)):0)+count("hotel")*18*(count("hotel")?Math.min(1,staffed("hotel")/(count("hotel")*20)):0));
  const recreation=Math.min(100,parks*10*(parks?Math.min(1,staffed("park")/(parks*4)):0)+count("stadium")*22*(count("stadium")?Math.min(1,staffed("stadium")/(count("stadium")*22)):0));
  const industrialOutput=Math.min(100,factories*20*(factories?Math.min(1,staffed("factory")/(factories*28)):0));
  const employmentRate=population?Math.min(100,workers/population*100):100;
  const green=Math.min(100,parks*17);
  const pollution=Math.min(100,factories*18+Math.max(0,factories-parks)*4);
  const balance=Math.min(electricity,waterSupply);
  const happiness=Math.max(8,Math.min(100,42+parks*4+schools*2+universities*3+hospitals*2+Math.min(jobs,population)*0.08+safety*0.12+mobility*0.08+culture*0.06+tourism*0.04+recreation*0.05-pollution*0.35-Math.abs(tax-8)*2-(population?Math.max(0,55-balance)*0.22:0)-(population?Math.max(0,45-employmentRate)*0.12:0)));
  return {homes,shops,factories,parks,power,water,schools,hospitals,roads,police,metro,universities,population,capacity,jobs,workers,employmentRate,happiness,health,education,green,pollution,electricity,waterSupply,safety,mobility,culture,tourism,recreation,industrialOutput};
}

function Metric({label,value,icon:Icon,suffix=""}:{label:string;value:number;icon:typeof Home;suffix?:string}) {
  return <div className={styles.metric}><span><Icon size={15}/>{label}</span><strong>{fa(value)}{suffix}</strong></div>;
}

export default function LightCity() {
  const canvasRef=useRef<HTMLCanvasElement>(null), fileRef=useRef<HTMLInputElement>(null);
  const [tiles,setTiles]=useState<TileMap>(initialCity),[tool,setTool]=useState<Tool>("road");
  const [workforce,setWorkforce]=useState<Record<string,number>>(()=>starterWorkforce(initialCity())),[selectedBuilding,setSelectedBuilding]=useState<string|null>(null);
  const [budget,setBudget]=useState(18000),[camera,setCamera]=useState<Point>({x:0,y:-8});
  const [zoom,setZoom]=useState(1),[hover,setHover]=useState<Point|null>(null);
  const [quality,setQuality]=useState(4),[qualityReady,setQualityReady]=useState(false),[qualitySetupOpen,setQualitySetupOpen]=useState(false);
  const [month,setMonth]=useState(1),[tax,setTax]=useState(8),[residents,setResidents]=useState(54),[notice,setNotice]=useState("به شهر آینده خوش آمدی؛ نخستین مأموریتت را شروع کن.");
  const [history,setHistory]=useState<CitySnapshot[]>([]),[grid,setGrid]=useState(true),[activeTab,setActiveTab]=useState<"build"|"manage"|"missions">("build");
  const [completed,setCompleted]=useState<string[]>([]),[lastReport,setLastReport]=useState("شهر آمادهٔ توسعه است.");
  const drag=useRef<{x:number;y:number;cx:number;cy:number;moved:boolean}|null>(null);
  const renderRef=useRef<()=>void>(()=>{});
  const [saved,setSaved]=useState(false),[hydrated,setHydrated]=useState(false),[viewportVersion,setViewportVersion]=useState(0);
  const stats=useMemo(()=>calculateStats(tiles,tax,residents,workforce),[tiles,tax,residents,workforce]);
  const selectedKind=selectedBuilding?tiles[selectedBuilding]:undefined;
  const selectedWorkers=selectedBuilding?workforce[selectedBuilding]||0:0;
  const selectedCapacity=selectedKind?(JOB_CAPACITY[selectedKind]||0):0;
  const hireWorker=()=>{if(!selectedBuilding||!selectedKind||selectedWorkers>=selectedCapacity)return;if(budget<HIRE_COST){setNotice("بودجه برای استخدام کافی نیست.");return;}remember();setBudget(v=>v-HIRE_COST);setWorkforce(prev=>({...prev,[selectedBuilding]:(prev[selectedBuilding]||0)+1}));setNotice("یک نیروی جدید استخدام شد؛ حقوق ماهانه در هزینه‌ها محاسبه می‌شود.");};
  const fireWorker=()=>{if(!selectedBuilding||selectedWorkers<=0)return;remember();setWorkforce(prev=>({...prev,[selectedBuilding]:Math.max(0,(prev[selectedBuilding]||0)-1)}));setNotice("یک نیرو از این ساختمان خارج شد؛ هزینهٔ حقوق کاهش یافت.");};
  const missions=useMemo(()=>MISSIONS.map(m=>({...m,progress:m.metric==="jobs"?Math.min(m.target,Math.floor(stats.jobs/22)):m.metric==="schools"?Math.min(m.target,stats.schools+stats.hospitals):Math.min(m.target,stats[m.metric] as number),done:completed.includes(m.id)})),[stats,completed]);
  const monthlyIncome=stats.homes*105+stats.shops*260+stats.factories*390+stats.population*tax*1.5+stats.universities*85+stats.workers*18+stats.tourism*22+stats.industrialOutput*4;
  const monthlyUpkeep=stats.roads*7+stats.power*85+stats.water*60+stats.schools*95+stats.hospitals*140+stats.parks*14+stats.factories*90+stats.police*110+stats.metro*125+stats.universities*180+stats.workers*JOB_WAGE;
  const net=monthlyIncome-monthlyUpkeep;

  useEffect(()=>{
    try{const savedQuality=localStorage.getItem("cultureNama.graphicsQuality.v1");if(savedQuality!==null){setQuality(Math.max(0,Math.min(10,Number(savedQuality)||0)));}else{setQualitySetupOpen(true);}}catch{setQualitySetupOpen(true);}finally{setQualityReady(true);}
  },[]);
  useEffect(()=>{if(qualityReady&&!qualitySetupOpen){try{localStorage.setItem("cultureNama.graphicsQuality.v1",String(quality));}catch{}}},[quality,qualityReady,qualitySetupOpen]);
  useEffect(()=>{
    try{
      const raw=localStorage.getItem("cultureNama.lightCity.v4") || localStorage.getItem("cultureNama.lightCity.v3") || localStorage.getItem("cultureNama.lightCity.v2");
      if(raw){const d=JSON.parse(raw) as SaveData;if((d.version===2||d.version===3||d.version===4)&&d.tiles&&typeof d.budget==="number"){setTiles(d.tiles);setBudget(d.budget);setMonth(d.month||1);setTax(d.tax??8);setResidents(typeof d.residents==="number"?d.residents:Object.values(d.tiles).filter(v=>v==="home").length*18);setHistory(normalizeHistory(d.history,d.budget));setCompleted(d.completed||[]);setWorkforce(d.workforce||starterWorkforce(d.tiles));}}
      else {const old=localStorage.getItem("cultureNama.lightCity.v1");if(old){const d=JSON.parse(old);if(d.tiles){setTiles(d.tiles);setResidents(Object.values(d.tiles).filter(v=>v==="home").length*18);}if(typeof d.budget==="number")setBudget(d.budget);if(d.month)setMonth(d.month);}}
    }catch{/* damaged local save: start fresh */}
    finally{setHydrated(true);}
  },[]);
  useEffect(()=>{
    if(!hydrated)return;
    try{localStorage.setItem("cultureNama.lightCity.v4",JSON.stringify({version:4,tiles,budget,month,tax,residents,history:history.slice(-20),completed,workforce} satisfies SaveData));setSaved(true);}
    catch{setSaved(false);}
  },[hydrated,tiles,budget,month,tax,residents,history,completed,workforce]);
  const render=useCallback(()=>{if(canvasRef.current)drawScene(canvasRef.current,tiles,camera,zoom,hover,grid,performance.now(),workforce,selectedBuilding,quality);},[tiles,camera,zoom,hover,grid,viewportVersion,workforce,selectedBuilding,quality]);
  useEffect(()=>{renderRef.current=render;render();},[render]);
  useEffect(()=>{if(quality===0)return;const interval=quality>=7?180:quality>=4?360:700;const timer=window.setInterval(()=>{if(document.visibilityState==="visible")renderRef.current();},interval);return()=>window.clearInterval(timer);},[quality]);
  useEffect(()=>{const handleResize=()=>setViewportVersion(v=>v+1);window.addEventListener("resize",handleResize,{passive:true});return()=>window.removeEventListener("resize",handleResize);},[]);

  const locate=(event:React.PointerEvent<HTMLCanvasElement>)=>{
    const rect=event.currentTarget.getBoundingClientRect();
    const sx=(event.clientX-rect.left-rect.width/2-camera.x)/zoom,sy=(event.clientY-rect.top-rect.height/2-camera.y)/zoom;
    const a=sx/(TW/2),b=sy/(TH/2);return{x:Math.round((a+b)/2),y:Math.round((b-a)/2)};
  };
  const remember=()=>setHistory(prev=>[...prev,{tiles,budget,workforce}].slice(-20));
  const placeAt=(point:Point)=>{
    if(point.x<0||point.y<0||point.x>=SIZE||point.y>=SIZE)return;
    const key=keyOf(point.x,point.y),current=tiles[key];
    if(current&&current!=="road"&&tool!=="erase"){setSelectedBuilding(key);setActiveTab("manage");setNotice("ساختمان انتخاب شد؛ نیروی انسانی و عملکردش را مدیریت کن.");return;}
    if(tool==="erase"){if(!current)return;remember();setTiles(prev=>{const next={...prev};delete next[key];return next;});setWorkforce(prev=>{const next={...prev};delete next[key];return next;});if(selectedBuilding===key)setSelectedBuilding(null);const refund=Math.floor(COST[current]*0.35);setBudget(v=>v+refund);setNotice("قطعه پاک شد؛ "+fa(refund)+" تومان از هزینه بازگشت.");return;}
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
  const undo=()=>{if(!history.length){setNotice("تغییری برای بازگردانی وجود ندارد.");return;}const previous=history[history.length-1];setTiles(previous.tiles);setBudget(previous.budget);setWorkforce(previous.workforce||{});setHistory(v=>v.slice(0,-1));setNotice("آخرین تغییر شهر بازگردانی شد.");};
  const nextMonth=()=>{
    const event=month%4===0?"جشنوارهٔ شهری: درآمد مراکز تجاری این ماه بیشتر شد.":stats.pollution>45?"هشدار محیط‌زیست: برای کاهش آلودگی پارک بساز.":stats.happiness>78?"خبر خوب: رضایت شهروندان بالاست و سرمایه‌گذاری افزایش یافته.":"گزارش ماهانه آماده شد؛ زیرساخت‌ها را متوازن نگه دار.";
    const bonus=month%4===0?Math.round(stats.shops*180):0;
    const vacant=Math.max(0,stats.capacity-stats.population),service=Math.min(stats.electricity,stats.waterSupply);
    const migration=vacant>0&&stats.happiness>=62&&service>=45&&stats.jobs>=stats.population*0.35?Math.min(vacant,Math.min(8,Math.max(1,Math.ceil((stats.happiness-55)/8)))):stats.happiness<35||service<20?-Math.min(stats.population,Math.min(4,Math.max(1,Math.ceil((35-stats.happiness)/10)+(service<20?1:0)))):0;
    const newResidents=Math.max(0,Math.min(stats.capacity,stats.population+migration));
    setResidents(newResidents);setBudget(v=>Math.max(0,v+net+bonus));setMonth(v=>v+1);setLastReport("درآمد "+fa(monthlyIncome+bonus)+" · هزینه "+fa(monthlyUpkeep)+" · مهاجرت "+(migration>=0?"+":"")+fa(migration)+" نفر");setNotice(migration>0?"شهروندان تازه به‌دلیل کیفیت مناسب زندگی وارد شهر شدند.":migration<0?"کاهش کیفیت خدمات باعث مهاجرت بخشی از جمعیت شد.":event);
  };
  const claim=(id:string,reward:number)=>{if(completed.includes(id))return;setCompleted(v=>[...v,id]);setBudget(v=>v+reward);setNotice("جایزهٔ مأموریت دریافت شد: "+fa(reward)+" تومان.");};
  const reset=()=>{if(!window.confirm("شهر فعلی و ذخیرهٔ آن پاک شود و از ابتدا شروع کنی؟"))return;setTiles(initialCity());setBudget(18000);setMonth(1);setTax(8);setResidents(54);setHistory([]);setCompleted([]);setWorkforce(starterWorkforce(initialCity()));setSelectedBuilding(null);setCamera({x:0,y:-8});setZoom(1);setNotice("شهر تازه ساخته شد.");};
  const zoomBy=(delta:number)=>setZoom(v=>Math.max(.55,Math.min(3.2,Number((v+delta).toFixed(2)))));
  const onWheel=(e:React.WheelEvent<HTMLCanvasElement>)=>{e.preventDefault();const rect=e.currentTarget.getBoundingClientRect(),qx=e.clientX-rect.left-rect.width/2,qy=e.clientY-rect.top-rect.height/2,factor=e.deltaY<0?1.12:.89,next=Math.max(.55,Math.min(3.2,Number((zoom*factor).toFixed(2)))),ratio=next/zoom;setCamera(prev=>({x:qx-(qx-prev.x)*ratio,y:qy-(qy-prev.y)*ratio}));setZoom(next);};
  const exportCity=()=>{const data:SaveData={version:4,tiles,budget,month,tax,residents,history:history.slice(-20),completed,workforce};const blob=new Blob([JSON.stringify(data,null,2)],{type:"application/json"});const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download="iran-farda-city.json";a.click();URL.revokeObjectURL(url);setNotice("فایل پشتیبان شهر آماده شد.");};
  const importCity=(e:ChangeEvent<HTMLInputElement>)=>{const file=e.target.files?.[0];if(!file)return;const reader=new FileReader();reader.onload=()=>{try{const d=JSON.parse(String(reader.result)) as SaveData;if((d.version!==2&&d.version!==3&&d.version!==4)||!d.tiles||typeof d.budget!=="number")throw new Error("invalid");remember();setTiles(d.tiles);setBudget(d.budget);setMonth(d.month||1);setTax(d.tax??8);setResidents(typeof d.residents==="number"?d.residents:Object.values(d.tiles).filter(v=>v==="home").length*18);setHistory(normalizeHistory(d.history,d.budget));setCompleted(d.completed||[]);setWorkforce(d.workforce||starterWorkforce(d.tiles));setNotice("شهر از فایل پشتیبان بازیابی شد.");}catch{setNotice("فایل انتخاب‌شده معتبر نیست.");}};reader.readAsText(file);e.target.value="";};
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
        <Metric label="نیروی کار" value={stats.workers} icon={Building2} suffix=" نفر"/>
        <Metric label="گردشگری" value={stats.tourism} icon={Landmark} suffix="٪"/>
        <Metric label="فرهنگ" value={stats.culture} icon={BookOpen} suffix="٪"/>
        <Metric label="نیروی کار" value={stats.workers} icon={Building2} suffix=" نفر"/>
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
            <p className={styles.toolTip}>برای حرکت نقشه بکش؛ چرخ موس یا دکمهٔ + برای زوم و دیدن جزئیات معماری است. برای ساخت، روی زمین کلیک کن.</p>
          </div>}
          {activeTab==="manage"&&<div className={styles.managePanel}>
            <h3>مدیریت شهر و نیروی انسانی</h3>
            {selectedKind&&selectedBuilding&&<section className={styles.buildingManage}>
              <div className={styles.buildingManageHead}><strong>{BUILDING_LABELS[selectedKind]}</strong><button onClick={()=>setSelectedBuilding(null)}>بستن</button></div>
              <p>نیروی انسانی: {fa(selectedWorkers)} از {fa(selectedCapacity)} نفر · بهره‌وری {fa(selectedCapacity?selectedWorkers/selectedCapacity*100:0)}٪</p>
              <p>{BUILDING_FUNCTIONS[selectedKind]}</p>
              <div className={styles.staffBar}><i style={{width:(selectedCapacity?selectedWorkers/selectedCapacity*100:0)+"%"}}/></div>
              <div className={styles.staffActions}><button onClick={hireWorker} disabled={selectedWorkers>=selectedCapacity||budget<HIRE_COST}>＋ استخدام نیرو · {fa(HIRE_COST)}</button><button onClick={fireWorker} disabled={selectedWorkers<=0}>− کاهش نیرو</button></div>
              <small>هر نیرو ماهانه {fa(JOB_WAGE)} تومان حقوق می‌گیرد. تکمیل کادر، بهره‌وری و خدمات ساختمان را افزایش می‌دهد.</small>
            </section>}
            <div className={styles.workforceSummary}><b>{fa(stats.workers)} نیروی فعال</b><span>ظرفیت شغلی: {fa(stats.jobs)} · حقوق ماهانه: {fa(stats.workers*JOB_WAGE)}</span></div><label className={styles.taxLabel}>نرخ مالیات <strong>{fa(tax)}٪</strong></label><input aria-label="نرخ مالیات" type="range" min="2" max="18" value={tax} onChange={e=>setTax(Number(e.target.value))} className={styles.range}/>
            <p className={styles.hint}>مالیات بیشتر درآمد را بالا می‌برد اما ممکن است رضایت شهروندان را کم کند.</p>
            <div className={styles.serviceRows}><span>برق‌رسانی <b>{fa(stats.electricity)}٪</b></span><div><i style={{width:stats.electricity+"%"}}/></div><span>آب‌رسانی <b>{fa(stats.waterSupply)}٪</b></span><div><i style={{width:stats.waterSupply+"%"}}/></div><span>پوشش سلامت <b>{fa(stats.health)}٪</b></span><div><i style={{width:stats.health+"%"}}/></div><span>آموزش <b>{fa(stats.education)}٪</b></span><div><i style={{width:stats.education+"%"}}/></div><span>امنیت عمومی <b>{fa(stats.safety)}٪</b></span><div><i style={{width:stats.safety+"%"}}/></div><span>حمل‌ونقل <b>{fa(stats.mobility)}٪</b></span><div><i style={{width:stats.mobility+"%"}}/></div><span>اشتغال <b>{fa(stats.employmentRate)}٪</b></span><div><i style={{width:stats.employmentRate+"%"}}/></div></div>
            <div className={styles.finance}><h4>گزارش مالی ماه</h4><span>درآمد <b>{fa(monthlyIncome)}</b></span><span>هزینه <b>{fa(monthlyUpkeep)}</b></span><span>تراز <b>{net>=0?"+":""}{fa(net)}</b></span><small>{lastReport}</small></div>
            <button className={styles.monthButton} onClick={nextMonth}><CalendarDays size={15}/> پایان ماه و دریافت درآمد</button>
          </div>}
          {activeTab==="missions"&&<div className={styles.missionPanel}><h3>مأموریت‌های شهر</h3><p className={styles.hint}>با تکمیل هدف‌ها جایزه بگیر و شهر را گسترش بده.</p>{missions.map(m=><article className={styles.mission} key={m.id}><div className={styles.missionHead}><strong>{m.title}</strong><span>{m.done?"✓":fa(m.progress)+"/"+fa(m.target)}</span></div><p>{m.description}</p><div className={styles.progress}><i style={{width:Math.min(100,m.progress/m.target*100)+"%"}}/></div><button disabled={m.done||m.progress<m.target} onClick={()=>claim(m.id,m.reward)}>{m.done?"جایزه دریافت شد":"دریافت "+fa(m.reward)+" تومان"}</button></article>)}</div>}
        </aside>
        <div className={styles.mapWrap}>
          <div className={styles.mapHud}><span><span className={styles.liveDot}/> شهر فعال · {fa(Object.keys(tiles).length)} قطعه · {zoom>=1.55?"نمای معماری دقیق":zoom>=1.15?"نمای نزدیک":"نمای شهر"}</span><div className={styles.graphicsControl}><label htmlFor="city-quality">جزئیات {fa(quality)} از ۱۰</label><input id="city-quality" aria-label="سطح جزئیات گرافیک از صفر تا ده" type="range" min="0" max="10" value={quality} onChange={e=>setQuality(Number(e.target.value))}/></div><div><button aria-label="کوچک‌نمایی" onClick={()=>zoomBy(-.1)}><Minus size={15}/></button><b>{fa(zoom*100)}٪{zoom>=1.55?" · جزئیات":""}</b><button aria-label="بزرگ‌نمایی" onClick={()=>zoomBy(.1)}><Plus size={15}/></button><button aria-label="بازنشانی دید" onClick={()=>{setCamera({x:0,y:-8});setZoom(1);}}><RotateCcw size={14}/></button></div></div>
          <canvas ref={canvasRef} className={styles.canvas} data-testid="light-city-canvas" aria-label="نقشهٔ تعاملی شهر؛ برای ساخت‌وساز روی قطعات زمین کلیک کن" onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={()=>{drag.current=null;}} onPointerLeave={()=>setHover(null)} onWheel={onWheel}/>
          <div className={styles.mapLegend}><span><i className={styles.legendRoad}/>خیابان</span><span><i className={styles.legendHome}/>مسکونی</span><span><i className={styles.legendShop}/>تجاری</span><span><i className={styles.legendPark}/>پارک</span></div>
          <div className={styles.mapActions}><button onClick={undo} disabled={!history.length}><Undo2 size={15}/> بازگشت</button><button onClick={()=>setGrid(v=>!v)}><ShieldCheck size={15}/>{grid?"خطوط زمین روشن":"خطوط زمین خاموش"}</button></div>
        </div>
      </div>
      <footer className={styles.bottomBar}>
        <div className={styles.message}><span>●</span>{notice}<small className={styles.residentCapacity}>ظرفیت: {fa(stats.population)} / {fa(stats.capacity)}</small></div>
        <div className={styles.actions}><span className={styles.saveState}><Save size={13}/>{saved?"ذخیره شد":"ذخیره‌سازی در دسترس نیست"}</span><button onClick={exportCity}><Download size={15}/> پشتیبان‌گیری</button><button onClick={()=>fileRef.current?.click()}><Upload size={15}/> بازیابی</button><input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={importCity}/><button className={styles.resetButton} onClick={reset}>شروع دوباره</button></div>
      </footer>
      <div className={styles.footer}><span><ShieldCheck size={13}/> ذخیرهٔ خودکار روی همین دستگاه</span><span>رندر دوبعدی کم‌مصرف · بدون مدل سه‌بعدی و پردازش دائمی</span></div>
      {qualityReady&&qualitySetupOpen&&<div className={styles.qualityOverlay}><section className={styles.qualityDialog} role="dialog" aria-modal="true" aria-labelledby="quality-title"><span className={styles.qualityEyebrow}>تنظیم اولیهٔ بازی</span><h2 id="quality-title">کیفیت گرافیک رایانه‌ات را انتخاب کن</h2><p>هرچه عدد بالاتر باشد، جزئیات معماری، وضوح و انیمیشن‌ها بیشتر می‌شود؛ برای جلوگیری از لگ، از سطح پیشنهادی شروع کن.</p><div className={styles.qualityValue}>{fa(quality)} <small>از ۱۰</small></div><input aria-label="انتخاب کیفیت اولیه گرافیک" type="range" min="0" max="10" value={quality} onChange={e=>setQuality(Number(e.target.value))}/><div className={styles.qualityScale}><span>۰ · کم‌مصرف‌ترین</span><span>۱۰ · حداکثر جزئیات</span></div><div className={styles.qualityTips}><span><b>۰ تا ۳</b> رایانهٔ ضعیف یا اولویت با روانی</span><span><b>۴ تا ۶</b> رایانهٔ معمولی · پیشنهاد شروع</span><span><b>۷ تا ۱۰</b> رایانهٔ قوی</span></div><button onClick={()=>setQualitySetupOpen(false)}>تأیید و ورود به شهر</button></section></div>}
    </section>
  );
}
