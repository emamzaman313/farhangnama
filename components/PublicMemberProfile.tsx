"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowUpLeft, BookOpenText, CalendarDays, ExternalLink, MapPin, ShieldCheck, UserRound } from "lucide-react";
import { MemberPageFrame } from "@/components/MemberPageFrame";
import { supabase } from "@/lib/supabase";
type PublicRole={name:string;symbol:string;badge_label:string};
type PublicBio={id:string;display_name:string;avatar_url:string|null;headline:string;bio:string;city:string;website:string;joined_at:string;roles:PublicRole[];published_posts_count:number};
type Story={id:string;title:string;caption:string;category:string;location:string;media_type:"image"|"video";media_url:string;thumbnail_url:string|null;created_at:string};
export function PublicMemberProfile({profileId}:{profileId:string}){
 const [profile,setProfile]=useState<PublicBio|null>(null);const [stories,setStories]=useState<Story[]>([]);const [loading,setLoading]=useState(true);const [error,setError]=useState("");
 useEffect(()=>{
  if(!supabase||!profileId)return;
  let active=true;
  void (async()=>{
   setLoading(true);setError("");
   const {data,error}=await supabase.rpc("get_public_member_profile",{p_profile_id:profileId});
   if(!active)return;
   if(error){setError("دریافت رزومه در حال حاضر ممکن نیست.");setLoading(false);return;}
   if(!data){setProfile(null);setLoading(false);return;}
   setProfile(data as unknown as PublicBio);
   const posts=await supabase.from("posts").select("id,title,caption,category,location,media_type,media_url,thumbnail_url,created_at").eq("author_id",profileId).eq("published",true).order("created_at",{ascending:false}).limit(12);
   if(active){setStories((posts.data||[]) as Story[]);if(posts.error)setError("بخشی از آثار عمومی بارگذاری نشد.");setLoading(false);}
  })();
  return()=>{active=false;};
 },[profileId]);
 if(loading)return <MemberPageFrame eyebrow="رزومهٔ فرهنگی" title="در حال آماده‌سازی معرفی…" description="اطلاعات عمومی عضو از سامانه دریافت می‌شود."><div className="member-hub-empty"><span className="member-hub-spinner"/><b>کمی صبر کن…</b></div></MemberPageFrame>;
 if(!profile)return <MemberPageFrame eyebrow="رزومهٔ فرهنگی" title="این صفحه در دسترس نیست" description="ممکن است عضو نمایش عمومی بیوگرافی را غیرفعال کرده باشد یا نشانی معتبر نباشد."><section className="member-hub-panel member-hub-empty"><span><ShieldCheck size={22}/></span><b>معرفی عمومی برای این حساب فعال نیست</b><p>فقط اعضایی که نمایش عمومی بیوگرافی را فعال کرده باشند، در این صفحه معرفی می‌شوند.</p><Link className="button button-primary" href="/">بازگشت به فرهنگ‌نما</Link></section></MemberPageFrame>;
 return <MemberPageFrame eyebrow="پروندهٔ عمومی همراه" title="رزومهٔ فرهنگی" description="اطلاعاتی که صاحب حساب برای نمایش عمومی انتخاب کرده است؛ اطلاعات خصوصی حساب در این صفحه نمایش داده نمی‌شود." actions={<Link className="button button-outline" href="/"><ArrowUpLeft size={14}/> بازگشت به روایت‌ها</Link>}>
  {error&&<div className="member-hub-notice error" role="status">{error}</div>}
  <section className="member-profile-hero">
   <div className="member-profile-avatar">{profile.avatar_url?<img src={profile.avatar_url} alt={"تصویر "+profile.display_name}/>:<UserRound size={32}/>}</div>
   <div className="member-profile-copy"><span className="member-hub-eyebrow"><ShieldCheck size={14}/> عضو فرهنگ‌نما</span><h1>{profile.display_name||"همراه فرهنگ"}</h1>{profile.headline&&<p>{profile.headline}</p>}<div className="member-hub-actions">{profile.city&&<span className="member-hub-pill"><MapPin size={12}/>{profile.city}</span>}<span className="member-hub-pill"><CalendarDays size={12}/>عضویت از {new Date(profile.joined_at).toLocaleDateString("fa-IR",{year:"numeric",month:"long"})}</span></div></div>
  </section>
  {profile.bio&&<section className="member-hub-panel"><div className="member-hub-panel-head"><div><h2>دربارهٔ من</h2><p>معرفی‌نامهٔ نوشته‌شده توسط صاحب حساب</p></div></div><p className="member-profile-bio">{profile.bio}</p></section>}
  {profile.website&&<section className="member-hub-panel"><h2 style={{fontSize:14}}>پیوندهای معرفی</h2><a className="text-link" href={/^https?:\/\//i.test(profile.website)?profile.website:"https://"+profile.website} target="_blank" rel="noreferrer"><ExternalLink size={14}/> وب‌سایت یا پیوند عمومی</a></section>}
  {profile.roles?.length>0&&<section className="member-hub-panel"><div className="member-hub-panel-head"><div><h2>مسئولیت‌های تأییدشده</h2><p>نشان‌های فعال و پذیرفته‌شدهٔ سازمانی.</p></div></div><div className="member-hub-actions">{profile.roles.map((r,i)=><span className="member-hub-pill success" key={i}>{r.symbol} {r.badge_label||r.name}</span>)}</div></section>}
  <section className="member-hub-panel"><div className="member-hub-panel-head"><div><h2>روایت‌های منتشرشده</h2><p>آثار عمومی منتسب به این عضو.</p></div><span className="member-hub-pill success">{profile.published_posts_count.toLocaleString("fa-IR")} اثر</span></div>
   {stories.length?<div className="discover-grid">{stories.map(story=><article className="discover-result-card" key={story.id}><Link href={"/story/"+story.id}>{story.thumbnail_url||story.media_type==="image"?<img className="discover-result-image" src={story.thumbnail_url||story.media_url} alt="" loading="lazy"/>:<div className="discover-result-image discover-result-placeholder"><BookOpenText size={22}/></div>}<div className="discover-result-copy"><span className="discover-result-type"><BookOpenText size={13}/>{story.category}</span><h3>{story.title}</h3><p>{story.caption}</p><small>{new Date(story.created_at).toLocaleDateString("fa-IR")}</small></div></Link></article>)}</div>:<div className="member-hub-empty"><span><BookOpenText size={21}/></span><b>هنوز روایت عمومی‌ای ثبت نشده است</b><p>با انتشار آثار عمومی، آن‌ها در این بخش به رزومه افزوده می‌شوند.</p></div>}
  </section>
 </MemberPageFrame>;
}
