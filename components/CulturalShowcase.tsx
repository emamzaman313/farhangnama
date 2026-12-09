"use client";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowLeft, ArrowRight, ArrowUpLeft, Building2, CalendarDays, ExternalLink, Film, Image as ImageIcon, MapPin, Play, ShieldCheck, Sparkles, UploadCloud, Users, X } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useSession } from "@/components/Providers";

type ShowcaseItem = { id:string; title:string; summary:string; detail:string; event_date:string|null; location:string; organizer:string; impact:string; participants_count:number|null; tags:string[]; project_url:string; category:string; media_type:"image"|"video"; object_path:string; poster_path:string|null; alt_text:string; is_featured:boolean; sort_order:number; created_at:string };
const imageUrl=(path:string|null)=>path&&supabase?supabase.storage.from("cultural-showcase").getPublicUrl(path).data.publicUrl:"";

export function CulturalShowcase({mode="rail"}:{mode?:"rail"|"gallery"}) {
 const {role}=useSession();
 const [items,setItems]=useState<ShowcaseItem[]>([]);
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState("");
 const [category,setCategory]=useState("همه");
 const [playing,setPlaying]=useState<string|null>(null);
 const [selectedItem,setSelectedItem]=useState<ShowcaseItem|null>(null);
 const [active,setActive]=useState(0);
 const track=useRef<HTMLDivElement>(null);
 const cards=useRef<(HTMLElement|null)[]>([]);
 const gallery=mode==="gallery";
 useEffect(()=>{let alive=true;(async()=>{if(!supabase){if(alive){setError("اتصال به نمایشگاه برقرار نشد.");setLoading(false)}return}
  const {data,error:e}=await supabase.from("cultural_showcase_items").select("id,title,summary,detail,event_date,location,organizer,impact,participants_count,tags,project_url,category,media_type,object_path,poster_path,alt_text,is_featured,sort_order,created_at").eq("is_published",true).order("is_featured",{ascending:false}).order("sort_order",{ascending:true}).order("created_at",{ascending:false}).limit(gallery?150:12);
  if(!alive)return;if(e)setError("نمونه‌کارها در حال حاضر بارگذاری نشدند.");else setItems((data||[]) as ShowcaseItem[]);setLoading(false);
 })();return()=>{alive=false}},[gallery]);
 const categories=useMemo(()=>["همه",...Array.from(new Set(items.map(x=>x.category).filter(Boolean)))],[items]);
 const visible=gallery&&category!=="همه"?items.filter(x=>x.category===category):items;
 useEffect(()=>{if(gallery||!track.current||!items.length)return;const node=track.current;const observer=new IntersectionObserver(entries=>{for(const entry of entries)if(entry.isIntersecting){const index=Number((entry.target as HTMLElement).dataset.index);if(Number.isFinite(index))setActive(index)}},{root:node,threshold:.62});cards.current.forEach(card=>card&&observer.observe(card));return()=>observer.disconnect()},[gallery,items]);
 const move=(delta:number)=>{const next=Math.max(0,Math.min(items.length-1,active+delta));cards.current[next]?.scrollIntoView({behavior:window.matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth",block:"nearest",inline:"center"});setActive(next)};
 useEffect(()=>{
  if(!selectedItem)return;
  const previousOverflow=document.body.style.overflow;
  document.body.style.overflow="hidden";
  const onKeyDown=(event:KeyboardEvent)=>{if(event.key==="Escape")setSelectedItem(null)};
  document.addEventListener("keydown",onKeyDown);
  return()=>{
   document.body.style.overflow=previousOverflow;
   document.removeEventListener("keydown",onKeyDown);
  };
 },[selectedItem]);
 const renderCard=(item:ShowcaseItem,index:number)=>{const media=imageUrl(item.object_path),poster=imageUrl(item.poster_path);return <article className="culture-showcase-card" key={item.id} ref={el=>{cards.current[index]=el}} data-index={index} role="group" aria-roledescription="اسلاید" aria-label={`${index+1} از ${visible.length}`}>
  <div className="culture-showcase-media">{item.media_type==="image"?<img src={media} alt={item.alt_text||item.title} loading={index===0?"eager":"lazy"} decoding="async" fetchPriority={index===0?"high":"auto"}/>:playing===item.id?<video src={media} poster={poster||undefined} controls autoPlay playsInline preload="metadata" onEnded={()=>setPlaying(null)}/>:<button className="culture-showcase-play" type="button" onClick={()=>setPlaying(item.id)} aria-label={`پخش ویدئوی ${item.title}`}>{poster?<img src={poster} alt="" loading="lazy" decoding="async"/>:<span className="culture-showcase-video-placeholder"><Film size={42}/></span>}<i><Play size={23} fill="currentColor"/></i></button>}
   <span className="culture-showcase-media-type">{item.media_type==="video"?<><Film size={12}/> ویدئو</>:<><ImageIcon size={12}/> تصویر</>}</span>
   {item.is_featured&&<span className="culture-showcase-featured"><Sparkles size={11}/> منتخب</span>}
  </div><div className="culture-showcase-card-copy"><span>{item.category||"فعالیت فرهنگی"}</span><h3>{item.title}</h3>{item.summary&&<p>{item.summary}</p>}<button type="button" className="culture-showcase-details-button" onClick={()=>setSelectedItem(item)}>دیدن جزئیات فعالیت <ArrowUpLeft size={13}/></button></div>
 </article>};
 return <section className={`culture-showcase ${gallery?"is-gallery":"is-rail"}`} id={gallery?undefined:"culture-showcase"} aria-labelledby="culture-showcase-title">
  <div className="culture-showcase-heading"><div><span className="culture-showcase-kicker"><Sparkles size={13}/> ثمرهٔ همراهی فرهنگی</span><h2 id="culture-showcase-title">{gallery?"نمایشگاه کارهای فرهنگی":"ببینیم با هم چه ساخته‌ایم"}</h2><p>{gallery?"گوشه‌ای از آثار و فعالیت‌هایی که فرهنگ‌نما برای فرهنگ و جامعه دنبال می‌کند.":"پیش از همراهی، با نمونه‌هایی از کارها و تلاش‌های فرهنگی آشنا شو."}</p></div>{!gallery&&<div className="culture-showcase-heading-actions">{role==="admin"&&<Link className="culture-showcase-admin-publish" href="/admin/finance/showcase"><ShieldCheck size={16}/> انتشار آثار <UploadCloud size={16}/></Link>}<Link className="culture-showcase-all" href="/donate/showcase">دیدن همهٔ نمونه‌کارها <ArrowUpLeft size={16}/></Link></div>}</div>
  {gallery&&items.length>0&&<div className="culture-showcase-filters" aria-label="دسته‌بندی نمونه‌کارها">{categories.map(value=><button key={value} type="button" className={category===value?"active":""} onClick={()=>setCategory(value)}>{value}</button>)}</div>}
  {loading?<div className="culture-showcase-state"><span className="culture-showcase-loader"/> در حال آماده‌سازی نمایشگاه…</div>:error?<div className="culture-showcase-state">{error}</div>:!visible.length?<div className="culture-showcase-state"><ImageIcon size={25}/><b>هنوز نمونه‌کاری برای نمایش منتشر نشده است.</b><span>به‌زودی آثار فرهنگی اینجا قرار می‌گیرند.</span></div>:gallery?<div className="culture-showcase-grid">{visible.map((item,index)=>renderCard(item,index))}</div>:<>
   <div className="culture-showcase-rail-wrap"><button className="culture-showcase-arrow previous" type="button" onClick={()=>move(-1)} disabled={active===0} aria-label="نمونه‌کار قبلی"><ArrowRight size={19}/></button><div className="culture-showcase-track" ref={track} role="region" aria-roledescription="چرخ‌وفلک" aria-label="نمونه‌کارهای فرهنگی" tabIndex={0}>{visible.map((item,index)=>renderCard(item,index))}</div><button className="culture-showcase-arrow next" type="button" onClick={()=>move(1)} disabled={active>=visible.length-1} aria-label="نمونه‌کار بعدی"><ArrowLeft size={19}/></button></div>
   <div className="culture-showcase-rail-footer"><div className="culture-showcase-progress" aria-label={`نمونه ${active+1} از ${visible.length}`}>{visible.map((item,index)=><button key={item.id} type="button" aria-label={`رفتن به نمونه ${index+1}`} aria-current={active===index?"true":undefined} onClick={()=>{cards.current[index]?.scrollIntoView({behavior:window.matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth",block:"nearest",inline:"center"});setActive(index)}}/>)}</div><span>{new Intl.NumberFormat("fa-IR").format(visible.length)} اثر منتشرشده</span></div>
  </>}
  {selectedItem&&typeof document!=="undefined"&&createPortal(
   <div className="culture-showcase-modal-backdrop" role="presentation" onClick={event=>{if(event.target===event.currentTarget)setSelectedItem(null)}}>
    <section className="culture-showcase-modal" role="dialog" aria-modal="true" aria-labelledby="culture-showcase-modal-title" onClick={event=>event.stopPropagation()}>
     <button type="button" className="culture-showcase-modal-close" onClick={()=>setSelectedItem(null)} aria-label="بستن جزئیات" autoFocus><X size={20}/></button>
     <div className="culture-showcase-modal-media">{selectedItem.media_type==="image"?<img src={imageUrl(selectedItem.object_path)} alt={selectedItem.alt_text||selectedItem.title}/>:<video src={imageUrl(selectedItem.object_path)} poster={imageUrl(selectedItem.poster_path)} controls playsInline preload="metadata"/>}</div>
     <div className="culture-showcase-modal-content"><span className="culture-showcase-kicker"><Sparkles size={13}/> گزارش فعالیت فرهنگی · {selectedItem.category}</span><h2 id="culture-showcase-modal-title">{selectedItem.title}</h2>{selectedItem.summary&&<p className="culture-showcase-modal-summary">{selectedItem.summary}</p>}
      <div className="culture-showcase-meta-grid">{selectedItem.event_date&&<span><CalendarDays size={15}/>{new Date(selectedItem.event_date+"T12:00:00").toLocaleDateString("fa-IR")}</span>}{selectedItem.location&&<span><MapPin size={15}/>{selectedItem.location}</span>}{selectedItem.organizer&&<span><Building2 size={15}/>{selectedItem.organizer}</span>}{selectedItem.participants_count!=null&&<span><Users size={15}/>{selectedItem.participants_count.toLocaleString("fa-IR")} مخاطب</span>}</div>
      {selectedItem.detail&&<div className="culture-showcase-modal-section"><h3>شرح کامل فعالیت</h3><p>{selectedItem.detail}</p></div>}{selectedItem.impact&&<div className="culture-showcase-modal-section impact"><h3>نتیجه و دستاورد</h3><p>{selectedItem.impact}</p></div>}
      {!!selectedItem.tags?.length&&<div className="culture-showcase-modal-tags">{selectedItem.tags.map(tag=><span key={tag}>#{tag}</span>)}</div>}
      {selectedItem.project_url&&<a className="culture-showcase-modal-link" href={selectedItem.project_url} target="_blank" rel="noreferrer">گزارش یا پیوند مرتبط <ExternalLink size={15}/></a>}
     </div>
    </section>
   </div>,
   document.body
  )}
 </section>;
}
