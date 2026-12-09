"use client";
import {useCallback,useEffect,useState,type ChangeEvent,type FormEvent} from "react";
import Link from "next/link";
import {ArrowLeft,ArrowUpLeft,Bell,Check,FileImage,Film,LoaderCircle,RefreshCw,ShieldCheck,UploadCloud,UsersRound,ImagePlus,Send} from "lucide-react";
import {useSession} from "@/components/Providers";
import {ThemeControl} from "@/components/ThemeControl";
import {supabase} from "@/lib/supabase";
import {createMediaUploadTarget,uploadMediaFile} from "@/lib/upload";

type Member={id:string;display_name:string;avatar_url:string|null;created_at:string};
export function StaffConsole(){
 const {user,profile,role,loading:sessionLoading}=useSession();
 const [access,setAccess]=useState(false),[checking,setChecking]=useState(true);
 const [members,setMembers]=useState<Member[]>([]),[selected,setSelected]=useState("");
 const [noticeType,setNoticeType]=useState<"announcement"|"warning">("announcement"),[noticeTitle,setNoticeTitle]=useState(""),[noticeBody,setNoticeBody]=useState("");
 const [storyTitle,setStoryTitle]=useState(""),[storyCaption,setStoryCaption]=useState(""),[storyLocation,setStoryLocation]=useState(""),[storyCategory,setStoryCategory]=useState("روایت محلی"),[file,setFile]=useState<File|null>(null);
 const [busy,setBusy]=useState(false),[progress,setProgress]=useState(0),[error,setError]=useState(""),[message,setMessage]=useState("");
 const loadMembers=useCallback(async()=>{if(!supabase)return;const {data,error:e}=await supabase.functions.invoke("admin-users",{body:{action:"staff_list"}});if(e||data?.error){setError(data?.error||"فهرست اعضا دریافت نشد.");return}setMembers((data.users||[]) as Member[]);},[]);
 useEffect(()=>{let alive=true;const check=async()=>{if(!supabase||!user){setAccess(false);setChecking(false);return}if(role==="admin"){setAccess(true);setChecking(false);return}const {data,error:e}=await supabase.from("user_role_assignments").select("id").eq("user_id",user.id).eq("role_code","role_64").eq("status","active").limit(1);if(alive){setAccess(!e&&!!data?.length);setChecking(false)}};void check();return()=>{alive=false}},[user?.id,role]);
 useEffect(()=>{if(access)void loadMembers()},[access,loadMembers]);
 const chooseFile=(e:ChangeEvent<HTMLInputElement>)=>{const f=e.target.files?.[0]||null;setError("");if(!f)return;const okImage=["image/jpeg","image/png","image/webp"].includes(f.type),okVideo=["video/mp4","video/webm"].includes(f.type);if(!okImage&&!okVideo){setError("فقط JPG، PNG، WebP، MP4 یا WebM پذیرفته می‌شود.");e.target.value="";return}if(f.size>150*1024*1024){setError("حداکثر حجم فایل ۱۵۰ مگابایت است.");e.target.value="";return}setFile(f)};
 const publishStory=async(e:FormEvent)=>{e.preventDefault();if(!supabase||!user||!file||!storyTitle.trim())return;setBusy(true);setError("");setMessage("");setProgress(0);let path="";try{const target=createMediaUploadTarget(file,"posts");path=target.objectPath;const url=await uploadMediaFile(file,"posts",setProgress,{target,watermarkEnabled:false});const {error:e2}=await supabase.from("posts").insert({author_id:user.id,title:storyTitle.trim(),caption:storyCaption.trim(),location:storyLocation.trim(),category:storyCategory.trim()||"روایت محلی",media_type:file.type.startsWith("image/")?"image":"video",media_url:url,published:true});if(e2)throw e2;setMessage("روایت با موفقیت منتشر شد.");setStoryTitle("");setStoryCaption("");setStoryLocation("");setFile(null);setProgress(0)}catch(e2){if(path)await supabase.storage.from("media").remove([path]);setError(e2 instanceof Error?e2.message:"انتشار روایت انجام نشد.")}finally{setBusy(false)}};
 const sendNotice=async(e:FormEvent)=>{e.preventDefault();if(!supabase||!selected||!noticeBody.trim())return;setBusy(true);setError("");setMessage("");const {data,error:e2}=await supabase.functions.invoke("admin-users",{body:{action:"staff_notice",userId:selected,actionType:noticeType,title:noticeTitle,body:noticeBody}});if(e2||data?.error)setError(data?.error||"ارسال پیام انجام نشد.");else{setMessage("پیام ثبت شد و هنگام ورود بعدی، فقط یک بار به کاربر نمایش داده می‌شود.");setNoticeTitle("");setNoticeBody("")}setBusy(false)};
 if(sessionLoading||checking)return <main className="staff-page"><div className="staff-shell">در حال بررسی دسترسی…</div></main>;
 if(!user||!access)return <main className="staff-page"><div className="staff-shell"><section className="staff-panel"><h1>دسترسی محدود</h1><p>این پنل فقط برای همکاران دارای مجوز فعال است.</p><Link className="staff-button" href="/">بازگشت به فرهنگ‌نما</Link></section></div></main>;
 return <main className="staff-page"><div className="staff-shell">
  <header className="staff-top"><div className="staff-brand">فرهنگ‌نما <small> / پنل مدیریت محدود</small></div><div className="staff-top-actions"><ThemeControl/><Link className="staff-button secondary" href="/">بازگشت به سایت <ArrowLeft size={15}/></Link></div></header>
  <section className="staff-hero"><small><ShieldCheck size={14}/> دسترسی تفویض‌شده و محدود</small><h1>پنل مدیریت همکاران</h1><p>{profile?.display_name||"همکار فرهنگ‌نما"}، از این بخش فقط قابلیت‌هایی را که به شما واگذار شده مدیریت می‌کنید. تنظیمات اصلی و اختیارات ادمین کل در این پنل وجود ندارد.</p></section>
  <section className="staff-cards">
   <Link className="staff-card" href="/admin/finance/showcase"><ImagePlus size={25}/><span><b>حمایت مالی</b><small>بارگذاری و انتشار عکس و ویدئو</small></span></Link>
   <a className="staff-card" href="#story-publish"><Film size={25}/><span><b>انتشار روایت</b><small>روایت تصویری و ویدئویی</small></span></a>
   <a className="staff-card" href="#members"><UsersRound size={25}/><span><b>اعضای سایت</b><small>مشاهده فهرست عمومی اعضا</small></span></a>
   <a className="staff-card" href="#member-notice"><Bell size={25}/><span><b>اخطار و اعلامیه</b><small>ارسال پیام خصوصی یک‌باره</small></span></a>
  </section>
  {(error||message)&&<div className={"staff-notice "+(error?"error":"success")} role={error?"alert":"status"}>{error||message}</div>}
  <section className="staff-panel" id="story-publish"><h2><Film size={20}/> انتشار روایت تصویری یا ویدئویی</h2><p>روایت پس از ثبت، مستقیماً در فید عمومی منتشر می‌شود. فقط عکس یا ویدئوی مجاز بارگذاری کن.</p>
   <form className="staff-form" onSubmit={publishStory}>
    <label>عنوان روایت<input value={storyTitle} onChange={e=>setStoryTitle(e.target.value)} maxLength={180} required placeholder="عنوان کوتاه و روشن"/></label>
    <label>دسته‌بندی<input value={storyCategory} onChange={e=>setStoryCategory(e.target.value)} maxLength={80}/></label>
    <label className="staff-wide">توضیحات<textarea value={storyCaption} onChange={e=>setStoryCaption(e.target.value)} maxLength={4000} placeholder="شرح کوتاهی از روایت…"/></label>
    <label>مکان (اختیاری)<input value={storyLocation} onChange={e=>setStoryLocation(e.target.value)} maxLength={180}/></label>
    <label className="staff-wide"><span>فایل عکس یا ویدئو</span><input type="file" accept="image/jpeg,image/png,image/webp,video/mp4,video/webm" onChange={chooseFile} required/><small>{file?file.name:"عکس تا ۱۵۰ مگابایت یا ویدئوی MP4/WebM تا ۱۵۰ مگابایت"}</small></label>
    {busy&&<div className="staff-wide"><div className="staff-progress"><i style={{width:progress+"%"}}/></div><small>{progress.toLocaleString("fa-IR")}٪</small></div>}
    <div className="staff-actions staff-wide"><button className="staff-button" disabled={busy||!file||!storyTitle.trim()}>{busy?<LoaderCircle size={16}/> : <UploadCloud size={16}/>} انتشار روایت</button></div>
   </form>
  </section>
  <section className="staff-panel" id="members"><div className="staff-actions" style={{justifyContent:"space-between"}}><h2><UsersRound size={20}/> فهرست اعضای فرهنگ‌نما</h2><button className="staff-button secondary" type="button" onClick={()=>void loadMembers()}><RefreshCw size={15}/> تازه‌سازی</button></div><p>فقط نام نمایشی و تصویر عمومی اعضا نمایش داده می‌شود؛ ایمیل، نشست‌ها و اطلاعات خصوصی در دسترس نیست.</p>
   <div className="staff-users">{members.map(m=><div className="staff-user" key={m.id}>{m.avatar_url?<img src={m.avatar_url} alt=""/>:<span className="staff-user-avatar"><UsersRound size={17}/></span>}<span><b>{m.display_name||"همراه فرهنگ"}</b><small>عضویت: {new Date(m.created_at).toLocaleDateString("fa-IR")}</small></span></div>)}</div>
  </section>
  <section className="staff-panel" id="member-notice"><h2><Bell size={20}/> ارسال اخطار یا اعلامیهٔ خصوصی</h2><p>پیام فقط برای عضو انتخاب‌شده ارسال می‌شود و هنگام ورود بعدی، یک‌بار به‌صورت پنجره نمایش داده می‌شود.</p>
   <form className="staff-form" onSubmit={sendNotice}>
    <label>عضو دریافت‌کننده<select value={selected} onChange={e=>setSelected(e.target.value)} required><option value="">انتخاب عضو…</option>{members.filter(m=>m.id!==user.id).map(m=><option key={m.id} value={m.id}>{m.display_name||"همراه فرهنگ‌نما"}</option>)}</select></label>
    <label>نوع پیام<select value={noticeType} onChange={e=>setNoticeType(e.target.value as "announcement"|"warning")}><option value="announcement">اعلامیه خصوصی</option><option value="warning">اخطار رسمی</option></select></label>
    <label className="staff-wide">عنوان پیام<input value={noticeTitle} onChange={e=>setNoticeTitle(e.target.value)} maxLength={120} placeholder="عنوان کوتاه"/></label>
    <label className="staff-wide">متن پیام<textarea value={noticeBody} onChange={e=>setNoticeBody(e.target.value)} maxLength={2000} required placeholder="متن پیام را بنویس…"/></label>
    <div className="staff-actions staff-wide"><button className="staff-button" disabled={busy||!selected||!noticeBody.trim()}><Send size={16}/> ارسال پیام</button></div>
   </form>
  </section>
  <p className="staff-foot">این نقش به اطلاعات مالی محرمانه، مدیریت حساب‌ها، بن و میوت، مدیریت نقش‌ها، تنظیمات سایت یا حذف محتوا دسترسی نمی‌دهد. همهٔ عملیات حساس همچنان زیر کنترل ادمین کل باقی می‌ماند.</p>
 </div></main>;
}
