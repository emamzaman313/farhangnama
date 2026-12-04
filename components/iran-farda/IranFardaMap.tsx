"use client";

import { useEffect, useMemo, useState } from "react";
import styles from "./IranFarda.module.css";

type Point = [number, number];
type ProvinceFeature = { name: string; english: string; polygons: Point[][][] };
type GeoData = { type: string; features: ProvinceFeature[] };

export function IranFardaMap({ selectedProvince, onSelect }: {
  selectedProvince?: string;
  onSelect: (province: string) => void;
}) {
  const [features, setFeatures] = useState<ProvinceFeature[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    fetch("/data/iran-provinces.json", { headers: { Accept: "application/json" } })
      .then(async (response) => {
        if (!response.ok) throw new Error("map-data");
        return response.json() as Promise<GeoData>;
      })
      .then((data) => {
        if (!active) return;
        if (!Array.isArray(data.features) || data.features.length !== 31) throw new Error("map-shape");
        setFeatures(data.features);
      })
      .catch(() => { if (active) setError("دادهٔ نقشه بارگذاری نشد. فهرست استان‌ها همچنان در دسترس است."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const projection = useMemo(() => {
    const points = features.flatMap((feature) => feature.polygons.flat(2));
    if (!points.length) return null;
    const longitudes = points.map((point) => point[0]);
    const latitudes = points.map((point) => point[1]);
    const minLon = Math.min(...longitudes), maxLon = Math.max(...longitudes);
    const minLat = Math.min(...latitudes), maxLat = Math.max(...latitudes);
    const width = 620, height = 690, pad = 22;
    const scale = Math.min((width - pad * 2) / (maxLon - minLon), (height - pad * 2) / (maxLat - minLat));
    const drawnWidth = (maxLon - minLon) * scale, drawnHeight = (maxLat - minLat) * scale;
    const offsetX = (width - drawnWidth) / 2, offsetY = (height - drawnHeight) / 2;
    const project = (point: Point) => [
      offsetX + (point[0] - minLon) * scale,
      height - offsetY - (point[1] - minLat) * scale,
    ] as const;
    return { width, height, project };
  }, [features]);

  const paths = useMemo(() => {
    if (!projection) return [];
    return features.map((feature) => {
      const d = feature.polygons.map((polygon) => polygon.map((ring) => {
        if (ring.length < 4) return "";
        return ring.map((point, index) => {
          const projected = projection.project(point);
          return (index === 0 ? "M " : "L ") + projected[0].toFixed(1) + " " + projected[1].toFixed(1);
        }).join(" ") + " Z";
      }).join(" ")).join(" ");
      return { name: feature.name, d };
    });
  }, [features, projection]);

  return <div className={styles.mapWrap}>
    {loading && <div className={styles.mapStatus} role="status">در حال بارگذاری مرز استان‌ها…</div>}
    {error && <div className={styles.mapStatus} role="alert">{error}</div>}
    {projection && <svg className={styles.iranSvg} viewBox={"0 0 " + projection.width + " " + projection.height} role="group" aria-label="نقشهٔ تعاملی استان‌های ایران">
      <defs><filter id="iranProvinceShadow" x="-10%" y="-10%" width="120%" height="120%"><feDropShadow dx="0" dy="2" stdDeviation="2" floodOpacity=".12" /></filter></defs>
      {paths.map((path) => <g key={path.name} role="button" tabIndex={0} aria-label={"انتخاب استان " + path.name} aria-pressed={selectedProvince === path.name} onClick={() => onSelect(path.name)} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onSelect(path.name); } }}>
        <path d={path.d} className={selectedProvince === path.name ? styles.provinceSelected : styles.provincePath} fillRule="evenodd" filter="url(#iranProvinceShadow)" />
        <title>{path.name}</title>
      </g>)}
    </svg>}
    <div className={styles.provincePicker} aria-label="فهرست استان‌ها">
      {features.map((feature) => <button key={feature.name} type="button" className={selectedProvince === feature.name ? styles.provinceChipActive : styles.provinceChip} aria-pressed={selectedProvince === feature.name} onClick={() => onSelect(feature.name)}>{feature.name}</button>)}
    </div>
    <p className={styles.mapAttribution}>مرز استان‌ها: داده‌های OpenStreetMap، پردازش‌شده از پروژهٔ iran-geojson؛ مجوز داده ODbL. نمایش نقشه به‌معنای ثبت موقعیت مکانی دقیق کاربران نیست.</p>
  </div>;
}
