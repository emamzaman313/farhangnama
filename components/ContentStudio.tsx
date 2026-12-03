"use client";
import { useCallback, useEffect, useState } from "react";
import { FilePlus2, FileText, Send, Save, Clock3, RotateCcw } from "lucide-react";
import { useSession } from "@/components/Providers";
import { MemberPageFrame, MemberSignInGate } from "@/components/MemberPageFrame";
import { supabase } from "@/lib/supabase";
type Submission={id:string;title:string;content:string;content_type:string;status:string;current_version:number;created_at:string;updated_at:string;rejection_reason:string|null};
const labels:Record<string,string>={draft:"پیش‌نویس",submitted:"ارسال‌شده",editing:"در حال ویرایش",source_check:"بررسی منابع",specialist_review:"بررسی تخصصی",approved:"تأییدشده",published:"منتشرشده",rejected:"نیازمند بازنگری",archived:"بایگانی"};
export function ContentStudio(){
 const {user,loading:authLoading}=useSession();const [items,setItems]=useState<Submission[]>([]);const [selected,setSelected]=useState<Submission|null>(null);const [title,setTitle]=useState("");const [content,setContent]=useState("");const [type,setType]=useState("story");const [busy,setBusy]=useState(false);const [loading,setLoading]=useState(true);const [error,setError]=useState("");const [message,setMessage]=useState("");
 const load=useCallback(async()=>{if(!user||!supabase)return;setLoading(true);const {data,error}=await supabase.from("content_submissions").select("id,title,content,content_type,status,current_version,created_at,updated_at,rejection_reason").eq("author_id",user.id).order("updated_at",{ascending:false}).limit(50);if(error)setError("پیش‌نویس‌ها بارگذاری نشدند.");else setItems((data||[]) as Submission[]);setLoading(false);},[user?.id]);
 useEffect(()=>{if(user)void load();else setLoading(false);},[user?.id,load]);
 const reset=()=>{setSelected(null);setTitle("");setContent("");setType("story");setError("");setMessage("");};
 const edit=(item:Submission)=>{setSelected(item);setTitle(item.title);setContent(item.content);setType(item.content_type);setError("");setMessage("");};
 const save=async(submit:boolean)=>{if(!user||!supabase)return;if(title.trim().length<4||content.trim().length<10){setError("عنوان دست‌کم ۴ نویسه و متن دست‌کم ۱۰ نویسه داشته باشد.");return;}if(selected&&!["draft","rejected","editing"].includes(selected.status)){setError("این اثر در مرحلهٔ بررسی است و فعلاً ویرایش مستقیم آن مجاز نیست.");return;}setBusy(true);setError("");setMessage("");
  try{
   let id=selected?.id||"";const version=(selected?.current_version||0)+1;
   if(!id){const {data,error}=await supabase.from("content_submissions").insert({author_id:user.id,title:title.trim(),content:content.trim(),content_type:type,status:"draft",current_version:1}).select("id").single();if(error)throw error;id=data.id;}
   else{const {error}=await supabase.from("content_submissions").update({title:title.trim(),content:content.trim(),content_type:type,current_version:version}).eq("id",id).eq("author_id",user.id);if(error)throw error;}
   const versionNo=selected?version:1;
   const {error:versionError}=await supabase.from("content_versions").insert({submission_id:id,version:versionNo,title:title.trim(),content:content.trim(),change_note:selected?"ذخیرهٔ نسخهٔ تازه توسط نویسنده":"نسخهٔ نخست",created_by:user.id});
   if(versionError)throw versionError;
   if(submit){const {error:submitError}=await supabase.from("content_submissions").update({status:"submitted"}).eq("id",id).eq("author_id",user.id);if(submitError)throw submitError;}
   setMessage(submit?"اثر برای بررسی ارسال شد.":"پیش‌نویس و نسخهٔ آن ذخیره شد.");reset();await load();
  }catch{setError("ذخیره انجام نشد. ممکن است اثر در مرحلهٔ بررسی باشد یا دسترسی نسخه‌گذاری کامل نشده باشد.");}
  finally{setBusy(false);}
 };
 if(authLoading)return <main className="member-hub-page"><div className="member-hub-frame"><div className="member-hub-empty"><span className="member-hub-spinner"/></div></div></main>;
 if(!user)return <MemberPageFrame active="/studio" eyebrow="کارگاه نویسندگان" title="کارگاه تولید محتوا" description="پیش‌نویس، نسخه‌ها و وضعیت بررسی آثار را مدیریت کن."><MemberSignInGate/></MemberPageFrame>;
 return <MemberPageFrame active="/studio" eyebrow="کارگاه تولید و نسخه‌گذاری" title="از ایده تا اثر فرهنگی" description="مقاله، روایت، گزارش یا رسانه را به‌صورت پیش‌نویس بساز، نسخه‌ها را ثبت کن و برای بررسی تحویل بده." actions={<button className="button button-outline" onClick={reset}><FilePlus2 size={15}/> اثر تازه</button>}>
 {error&&<div className="member-hub-notice error" role="alert">{error}</div>}{message&&<div className="member-hub-notice success" role="status">{message}</div>}
 <div className="member-hub-two-col">
  <section className="member-hub-panel"><div className="member-hub-panel-head"><div><h2>{selected?"ویرایش پیش‌نویس":"ساخت اثر تازه"}</h2><p>ذخیره، نسخه‌گذاری و ارسال برای بررسی.</p></div><FileText size={18}/></div>
   <form className="member-hub-form" onSubmit={e=>{e.preventDefault();void save(false);}}>
    <div className="member-hub-field"><label htmlFor="studio-title">عنوان اثر</label><input id="studio-title" value={title} onChange={e=>setTitle(e.target.value)} maxLength={180} required minLength={4}/></div>
    <div className="member-hub-field"><label htmlFor="studio-type">نوع محتوا</label><select id="studio-type" value={type} onChange={e=>setType(e.target.value)}><option value="story">روایت</option><option value="article">مقاله</option><option value="report">گزارش</option><option value="media">رسانه</option></select></div>
    <div className="member-hub-field"><label htmlFor="studio-content">متن یا توضیح محتوا</label><textarea id="studio-content" value={content} onChange={e=>setContent(e.target.value)} maxLength={30000} minLength={10} required placeholder="ایده، روایت یا متن خودت را بنویس…"/></div>
    <p className="member-hub-muted">{content.length.toLocaleString("fa-IR")} / ۳۰٬۰۰۰ نویسه</p>
    <div className="member-hub-actions"><button className="button button-primary" type="submit" disabled={busy}><Save size={14}/>{busy?"در حال ذخیره…":"ذخیرهٔ پیش‌نویس"}</button><button className="button button-outline" type="button" disabled={busy} onClick={()=>void save(true)}><Send size={14}/> ارسال برای بررسی</button>{selected&&<button className="button button-outline" type="button" onClick={reset}><RotateCcw size={14}/> لغو ویرایش</button>}</div>
   </form>
  </section>
  <section className="member-hub-panel"><div className="member-hub-panel-head"><div><h2>میز آثار من</h2><p>برای ادامهٔ کار یک اثر را انتخاب کن.</p></div><span className="member-hub-pill">{items.length.toLocaleString("fa-IR")} اثر</span></div>
   {loading?<div className="member-hub-empty"><span className="member-hub-spinner"/></div>:items.length?<div className="member-hub-list">{items.map(item=><button type="button" className="member-hub-row" key={item.id} onClick={()=>edit(item)} style={{width:"100%",textAlign:"start",background:"transparent",border:0,cursor:"pointer"}}><span className="member-stat-icon"><FileText size={15}/></span><span className="member-hub-row-main"><b>{item.title}</b><p>{labels[item.status]||item.status} · نسخهٔ {item.current_version.toLocaleString("fa-IR")}</p><small className="member-hub-muted"><Clock3 size={11}/> {new Date(item.updated_at).toLocaleDateString("fa-IR")}</small>{item.rejection_reason&&<p>{item.rejection_reason}</p>}</span><span className="member-hub-pill">{labels[item.status]||item.status}</span></button>)}</div>:<div className="member-hub-empty"><span><FilePlus2 size={21}/></span><b>هنوز اثری نساخته‌ای</b><p>اولین روایت یا مقالهٔ خود را در فرم کنار این بخش بنویس.</p></div>}
  </section>
 </div>
 <section className="member-hub-panel"><div className="member-hub-panel-head"><div><h2>گردش کار انتشار</h2><p>ارسال محتوا به‌معنای انتشار عمومی نیست؛ اثر باید مراحل بازبینی و تأیید را طی کند.</p></div></div><div className="member-hub-actions"><span className="member-hub-pill">۱. پیش‌نویس</span><span className="member-hub-pill">۲. ارسال</span><span className="member-hub-pill">۳. بررسی تخصصی و منابع</span><span className="member-hub-pill success">۴. تأیید و انتشار</span></div></section>
 </MemberPageFrame>;
}
