"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Building2, Car, Eraser, Home, Leaf, Minus, Plus, RotateCcw, Save, Zap, Droplets, CalendarDays } from "lucide-react";
import styles from "./LightCity.module.css";

type Kind = "road" | "home" | "park" | "power" | "water";
type Tool = Kind | "erase";
type Point = { x: number; y: number };
type TileMap = Record<string, Kind>;
const SIZE = 26;
const TW = 52;
const TH = 26;
const COST: Record<Kind, number> = { road: 80, home: 520, park: 260, power: 850, water: 620 };
const TOOLS: { id: Tool; title: string; hint: string; icon: typeof Home }[] = [
  { id: "road", title: "خیابان", hint: "۸۰", icon: Car },
  { id: "home", title: "خانه", hint: "۵۲۰", icon: Home },
  { id: "park", title: "پارک", hint: "۲۶۰", icon: Leaf },
  { id: "power", title: "نیروگاه", hint: "۸۵۰", icon: Zap },
  { id: "water", title: "آب‌رسانی", hint: "۶۲۰", icon: Droplets },
  { id: "erase", title: "پاک‌کن", hint: "رایگان", icon: Eraser },
];
const keyOf = (x: number, y: number) => x + "," + y;
function initialCity(): TileMap {
  const map: TileMap = {};
  for (let x = 2; x < SIZE - 2; x++) map[keyOf(x, 13)] = "road";
  for (let y = 5; y < SIZE - 4; y++) map[keyOf(13, y)] = "road";
  map[keyOf(12, 12)] = "road";
  map[keyOf(14, 14)] = "road";
  map[keyOf(10, 11)] = "home";
  map[keyOf(16, 12)] = "home";
  map[keyOf(11, 15)] = "park";
  map[keyOf(15, 15)] = "home";
  map[keyOf(12, 9)] = "power";
  map[keyOf(15, 9)] = "water";
  return map;
}

function polygon(ctx: CanvasRenderingContext2D, points: Point[], fill: string, stroke?: string) {
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 0.7; ctx.stroke(); }
}

function drawBuilding(ctx: CanvasRenderingContext2D, x: number, y: number, kind: Kind, size: number) {
  const h = kind === "home" ? 22 : kind === "power" ? 18 : 13;
  const w = kind === "home" ? 22 : kind === "power" ? 25 : 19;
  const left = x - w / 2;
  const right = x + w / 2;
  const base = y - 3;
  const roof = base - h;
  if (kind === "home") {
    polygon(ctx, [{x:left,y:base},{x:left,y:roof+7},{x:x,y:roof},{x:x,y:base+6}], "#b86f4b");
    polygon(ctx, [{x:x,y:roof},{x:right,y:roof+7},{x:right,y:base},{x:x,y:base+6}], "#8f513b");
    polygon(ctx, [{x:left,y:roof+7},{x:x,y:roof},{x:right,y:roof+7},{x:x,y:roof+14}], "#e6b27d");
    ctx.fillStyle = "#f8e6c8"; ctx.fillRect(x-3, base-12, 5, 6);
    ctx.fillStyle = "#4c6f78"; ctx.fillRect(x+6, base-10, 4, 5);
  } else if (kind === "park") {
    ctx.fillStyle = "#6b9b58";
    ctx.fillRect(x-1, base-12, 2, 12);
    ctx.beginPath(); ctx.arc(x, base-16, 9, 0, Math.PI*2); ctx.fillStyle = "#4d965d"; ctx.fill();
    ctx.beginPath(); ctx.arc(x-5, base-13, 6, 0, Math.PI*2); ctx.fillStyle = "#70ad65"; ctx.fill();
  } else if (kind === "power") {
    polygon(ctx, [{x:left,y:base},{x:left,y:roof+4},{x:x,y:roof},{x:x,y:base+5}], "#788c96");
    polygon(ctx, [{x:x,y:roof},{x:right,y:roof+4},{x:right,y:base},{x:x,y:base+5}], "#536b78");
    polygon(ctx, [{x:left,y:roof+4},{x:x,y:roof-4},{x:right,y:roof+4},{x:x,y:roof+10}], "#a5b8b8");
    ctx.fillStyle = "#f1c56d"; ctx.fillRect(x-3, roof+2, 6, 4);
  } else if (kind === "water") {
    polygon(ctx, [{x:left,y:base},{x:left,y:roof+5},{x:x,y:roof},{x:x,y:base+5}], "#4e8eaa");
    polygon(ctx, [{x:x,y:roof},{x:right,y:roof+5},{x:right,y:base},{x:x,y:base+5}], "#326d8c");
    polygon(ctx, [{x:left,y:roof+5},{x:x,y:roof},{x:right,y:roof+5},{x:x,y:roof+11}], "#8bc4d5");
    ctx.fillStyle = "#d9f3f6"; ctx.fillRect(x-2, roof+1, 4, 5);
  }
}

function drawScene(canvas: HTMLCanvasElement, tiles: TileMap, camera: Point, zoom: number, hover: Point | null) {
  const rect = canvas.getBoundingClientRect();
  const width = Math.max(1, rect.width);
  const height = Math.max(1, rect.height);
  const dpr = Math.min(window.devicePixelRatio || 1, 1.25);
  const pixelWidth = Math.round(width * dpr);
  const pixelHeight = Math.round(height * dpr);
  if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
    canvas.width = pixelWidth;
    canvas.height = pixelHeight;
  }
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = "#b9d6c5";
  ctx.fillRect(0, 0, width, height);
  ctx.save();
  ctx.translate(width / 2 + camera.x, height / 2 + camera.y);
  ctx.scale(zoom, zoom);

  const minSum = 0;
  for (let sum = minSum; sum <= (SIZE - 1) * 2; sum++) {
    for (let x = Math.max(0, sum - SIZE + 1); x <= Math.min(SIZE - 1, sum); x++) {
      const y = sum - x;
      const cx = (x - y) * TW / 2;
      const cy = (x + y) * TH / 2;
      const kind = tiles[keyOf(x, y)];
      const base = kind === "road" ? "#596c70" : (x + y) % 2 ? "#91b78c" : "#9bc194";
      polygon(ctx, [{x:cx,y:cy-TH/2},{x:cx+TW/2,y:cy},{x:cx,y:cy+TH/2},{x:cx-TW/2,y:cy}], base, "#7ca77d");
      if (kind === "road") {
        ctx.strokeStyle = "#d8d1a9"; ctx.lineWidth = 1.3;
        ctx.setLineDash([4, 5]);
        ctx.beginPath(); ctx.moveTo(cx-15,cy); ctx.lineTo(cx+15,cy); ctx.stroke(); ctx.setLineDash([]);
      } else if (kind) {
        drawBuilding(ctx, cx, cy, kind, zoom);
      } else if ((x * 7 + y * 11) % 37 === 0) {
        ctx.fillStyle = "#6d9d63"; ctx.beginPath(); ctx.arc(cx, cy-2, 2, 0, Math.PI*2); ctx.fill();
      }
      if (hover && hover.x === x && hover.y === y) {
        polygon(ctx, [{x:cx,y:cy-TH/2},{x:cx+TW/2,y:cy},{x:cx,y:cy+TH/2},{x:cx-TW/2,y:cy}], "rgba(255,255,255,.25)", "#fff4b0");
      }
    }
  }
  ctx.restore();
}

export default function LightCity() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [tiles, setTiles] = useState<TileMap>(initialCity);
  const [tool, setTool] = useState<Tool>("road");
  const [budget, setBudget] = useState(12000);
  const [camera, setCamera] = useState<Point>({ x: 0, y: -8 });
  const [zoom, setZoom] = useState(1);
  const [hover, setHover] = useState<Point | null>(null);
  const [month, setMonth] = useState(1);
  const [notice, setNotice] = useState("یک قطعه زمین انتخاب کن و شهر را گسترش بده.");
  const drag = useRef<{x:number;y:number;cx:number;cy:number; moved:boolean} | null>(null);
  const saved = useRef(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem("cultureNama.lightCity.v1");
      if (raw) {
        const data = JSON.parse(raw) as { tiles?: TileMap; budget?: number; month?: number };
        if (data.tiles && typeof data.tiles === "object") setTiles(data.tiles);
        if (typeof data.budget === "number") setBudget(data.budget);
        if (typeof data.month === "number") setMonth(data.month);
      }
    } catch { /* ignore corrupt local save */ }
  }, []);

  const render = useCallback(() => {
    if (canvasRef.current) drawScene(canvasRef.current, tiles, camera, zoom, hover);
  }, [tiles, camera, zoom, hover]);

  useEffect(() => { render(); }, [render]);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const observer = new ResizeObserver(() => render());
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [render]);

  useEffect(() => {
    try { localStorage.setItem("cultureNama.lightCity.v1", JSON.stringify({ tiles, budget, month })); saved.current = true; }
    catch { /* storage may be unavailable */ }
  }, [tiles, budget, month]);

  const counts = useMemo(() => {
    const values = Object.values(tiles);
    const homes = values.filter(v => v === "home").length;
    const parks = values.filter(v => v === "park").length;
    const power = values.filter(v => v === "power").length;
    const water = values.filter(v => v === "water").length;
    return { homes, parks, power, water, population: homes * 12, roads: values.filter(v => v === "road").length };
  }, [tiles]);
  const happiness = Math.min(98, 54 + counts.parks * 7 + Math.min(counts.power, 2) * 4 + Math.min(counts.water, 2) * 4);

  const locate = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const sx = (event.clientX - rect.left - rect.width / 2 - camera.x) / zoom;
    const sy = (event.clientY - rect.top - rect.height / 2 - camera.y) / zoom;
    const a = sx / (TW / 2);
    const b = sy / (TH / 2);
    return { x: Math.round((a + b) / 2), y: Math.round((b - a) / 2) };
  };

  const placeAt = (point: Point) => {
    if (point.x < 0 || point.y < 0 || point.x >= SIZE || point.y >= SIZE) return;
    const key = keyOf(point.x, point.y);
    const current = tiles[key];
    if (tool === "erase") {
      if (!current) return;
      setTiles(prev => { const next = { ...prev }; delete next[key]; return next; });
      setNotice("ساخت‌وساز این قطعه پاک شد.");
      return;
    }
    if (current === tool) { setNotice("این قطعه از قبل همین کاربری را دارد."); return; }
    if (current) { setNotice("این قطعه اشغال است؛ اول با پاک‌کن آن را خالی کن."); return; }
    const cost = COST[tool as Kind];
    if (budget < cost) { setNotice("بودجه کافی نیست؛ ماه بعد درآمد شهر را دریافت کن."); return; }
    if (tool !== "road") {
      const adjacent = [[1,0],[-1,0],[0,1],[0,-1]].some(([dx,dy]) => tiles[keyOf(point.x+dx,point.y+dy)] === "road");
      if (!adjacent) { setNotice("برای ساخت این بنا، ابتدا یک خیابان در خانه کناری بساز."); return; }
    }
    setTiles(prev => ({ ...prev, [key]: tool as Kind }));
    setBudget(prev => prev - cost);
    setNotice("ساختمان جدید با موفقیت ساخته شد.");
  };

  const onPointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { x: event.clientX, y: event.clientY, cx: camera.x, cy: camera.y, moved: false };
  };
  const onPointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const point = locate(event);
    setHover(point.x >= 0 && point.y >= 0 && point.x < SIZE && point.y < SIZE ? point : null);
    if (!drag.current) return;
    const dx = event.clientX - drag.current.x;
    const dy = event.clientY - drag.current.y;
    if (Math.abs(dx) + Math.abs(dy) > 4) drag.current.moved = true;
    if (drag.current.moved) setCamera({ x: drag.current.cx + dx, y: drag.current.cy + dy });
  };
  const onPointerUp = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const state = drag.current;
    drag.current = null;
    if (state && !state.moved) placeAt(locate(event));
  };
  const nextMonth = () => {
    const income = counts.homes * 115 + counts.parks * 12;
    const upkeep = counts.roads * 8 + counts.power * 75 + counts.water * 55;
    setBudget(value => value + income - upkeep);
    setMonth(value => value + 1);
    setNotice("گزارش ماه " + (month + 1) + ": درآمد " + income.toLocaleString("fa-IR") + "، هزینه نگهداری " + upkeep.toLocaleString("fa-IR") + " تومان.");
  };
  const reset = () => {
    if (!window.confirm("شهر فعلی پاک و شهر نمونه جایگزین شود؟")) return;
    setTiles(initialCity()); setBudget(12000); setMonth(1); setCamera({x:0,y:-8}); setZoom(1);
    setNotice("شهر از نو آغاز شد.");
  };
  const zoomBy = (delta: number) => setZoom(value => Math.max(0.55, Math.min(1.7, Number((value + delta).toFixed(2)))));

  return (
    <section className={styles.shell} data-light-city="true" aria-label="شهرساز سبک ایران آینده">
      <div className={styles.topbar}>
        <div className={styles.brand}><span className={styles.brandMark}><Building2 size={20}/></span><div><strong>ایرانِ فردا</strong><small>شهرساز سبک · نسخهٔ کم‌مصرف</small></div></div>
        <div className={styles.stats}>
          <div><small>بودجه</small><strong>{budget.toLocaleString("fa-IR")} <i>تومان</i></strong></div>
          <div><small>جمعیت</small><strong>{counts.population.toLocaleString("fa-IR")} <i>نفر</i></strong></div>
          <div><small>رضایت</small><strong>{happiness.toLocaleString("fa-IR")}٪</strong></div>
        </div>
      </div>
      <div className={styles.workspace}>
        <aside className={styles.tools}>
          <div className={styles.toolsTitle}>ابزار ساخت</div>
          {TOOLS.map(item => {
            const Icon = item.icon;
            return <button key={item.id} type="button" className={tool === item.id ? styles.toolActive : styles.tool} onClick={() => setTool(item.id)}>
              <Icon size={18}/><span>{item.title}</span><small>{item.hint}</small>
            </button>;
          })}
          <div className={styles.toolTip}>برای جابه‌جایی نقشه، بکش. برای ساخت، روی زمین ضربه بزن.</div>
        </aside>
        <div className={styles.mapWrap}>
          <div className={styles.mapHud}><span><span className={styles.liveDot}/> جهان آماده است</span><div><button type="button" aria-label="کوچک‌نمایی" onClick={() => zoomBy(-0.1)}><Minus size={16}/></button><b>{Math.round(zoom*100)}٪</b><button type="button" aria-label="بزرگ‌نمایی" onClick={() => zoomBy(0.1)}><Plus size={16}/></button><button type="button" aria-label="بازنشانی دید" onClick={() => {setCamera({x:0,y:-8});setZoom(1);}}><RotateCcw size={15}/></button></div></div>
          <canvas ref={canvasRef} className={styles.canvas} data-testid="light-city-canvas" aria-label="نقشهٔ تعاملی شهر؛ برای ساخت‌وساز روی قطعات زمین کلیک کن" onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={() => {drag.current=null;}} onPointerLeave={() => setHover(null)} />
          <div className={styles.mapLegend}><span><i className={styles.legendRoad}/> خیابان</span><span><i className={styles.legendHome}/> مسکونی</span><span><i className={styles.legendPark}/> فضای سبز</span></div>
        </div>
      </div>
      <div className={styles.bottomBar}>
        <div className={styles.message}><span>●</span>{notice}</div>
        <div className={styles.actions}><div className={styles.month}><CalendarDays size={15}/> ماه {month.toLocaleString("fa-IR")}</div><button type="button" className={styles.monthButton} onClick={nextMonth}>پایان ماه و دریافت درآمد</button><button type="button" className={styles.resetButton} onClick={reset}>شروع دوباره</button></div>
      </div>
      <div className={styles.footer}><span><Save size={13}/> ذخیرهٔ خودکار روی همین دستگاه {saved.current ? "فعال" : "در حال آماده‌سازی"}</span><span>بدون مدل سه‌بعدی سنگین · بدون بارگذاری دارایی حجیم · رندر فقط هنگام تغییر تصویر</span></div>
    </section>
  );
}
