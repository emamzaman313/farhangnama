"use client";
import Link from "next/link";
import {useEffect,useState,type ChangeEvent} from "react";
import {ArrowLeft,ArrowUpLeft,Check,CheckCircle2,Copy,FileCheck2,HeartHandshake,LoaderCircle,LockKeyhole,ShieldCheck,UploadCloud,WalletCards} from "lucide-react";
import {SiteHeader} from "@/components/SiteHeader";
import {useSession} from "@/components/Providers";
import {supabase} from "@/lib/supabase";
import {getBankCardTheme} from "@/lib/bank-card-design";
type Bank={bank_name:string;card_holder:string;card_number:string;donation_message:string};
const money=new Intl.NumberFormat("fa-IR"),types=["image/jpeg","image/png","image/webp","application/pdf"],maxSize=8*1024*1024;
export function PrintDonationExperience(){
 const {user,profile,loading:sessionLoading}=useSession();
 const [bank,setBank]=useState<Bank|null>(null),[loading,setLoading]=useState(true);
 const [name,setName]=useState(""),[amount,setAmount]=useState(""),[reference,setReference]=useState(""),[message,setMessage]=useState("");
 const [file,setFile]=useState<File|null>(null),[requestId,setRequestId]=useState(""),[path,setPath]=useState(""),[done,setDone]=useState("");
 const [busy,setBusy]=useState(false),[copied,setCopied]=useState(false),[error,setError]=useState("");
 useEffect(()=>{let alive=true;(async()=>{if(!supabase){setLoading(false);setError("اتصال به سامانه برقرار نیست.");return;}const {data,error:e}=await supabase.from("site_settings").select("bank_name,card_holder,card_number,donation_message").eq("id",1).maybeSingle();if(!alive)return;if(e)setError("اطلاعات کارت بانکی بارگذاری نشد.");else setBank(data as Bank|null);setLoading(false);})();return()=>{alive=false}},[]);
 useEffect(()=>{if(profile?.display_name&&!name)setName(profile.display_name)},[profile?.display_name,name]);
 const card=(bank?.card_number||"").replace(/\D/g,""),hasBank=card.length===16&&!!bank?.bank_name?.trim()&&!!bank?.card_holder?.trim(),sum=Number(amount.replace(/\D/g,""))||0;
 const copy=async()=>{try{if(navigator.clipboard?.writeText)await navigator.clipboard.writeText(card);else{const el=document.createElement("textarea");el.value=card;el.style.position="fixed";el.style.opacity="0";document.body.appendChild(el);el.select();if(!document.execCommand("copy"))throw Error();el.remove()}setCopied(true);window.setTimeout(()=>setCopied(false),1900)}catch{setError("کپی خودکار نشد؛ شماره را دستی انتخاب کن.")}};
 const choose=(e:ChangeEvent<HTMLInputElement>)=>{const f=e.target.files?.[0]||null;setError("");if(!f){setFile(null);return}if(!types.includes(f.type)){setError("فقط JPG، PNG، WebP یا PDF پذیرفته می‌شود.");e.target.value="";return}if(f.size>maxSize){setError("حجم فیش باید کمتر از ۸ مگابایت باشد.");e.target.value="";return}setFile(f)};
 const submit=async()=>{setError("");if(!supabase||!user){setError("برای ارسال فیش ابتدا وارد حساب شو.");return}if(!hasBank||sum<1000||(!file&&!path)){setError("مبلغ و فیش واریزی را بررسی کن.");return}setBusy(true);let id=requestId;
  if(!id){const {data,error:e}=await supabase.from("support_requests").insert({user_id:user.id,amount_toman:sum,donor_name:name.trim()||profile?.display_name||null,message:message.trim(),transfer_reference:reference.trim(),payment_status:"awaiting_transfer",items_snapshot:[]}).select("id").single();if(e||!data){setBusy(false);setError("ثبت درخواست انجام نشد؛ دوباره تلاش کن.");return}id=data.id;setRequestId(id)}
  let receiptPath=path;if(file&&!receiptPath){const ext=file.type==="application/pdf"?"pdf":file.type==="image/png"?"png":file.type==="image/webp"?"webp":"jpg";receiptPath=user.id+"/"+id+"/"+crypto.randomUUID()+"."+ext;setPath(receiptPath)}
  if(file&&receiptPath){const {error:e}=await supabase.storage.from("payment-receipts").upload(receiptPath,file,{cacheControl:"3600",upsert:true,contentType:file.type});if(e){setBusy(false);setError("بارگذاری فیش کامل نشد؛ اینترنت را بررسی و دوباره تلاش کن.");return}}
  const {error:e}=await supabase.rpc("attach_support_receipt",{p_request_id:id,p_receipt_path:receiptPath});setBusy(false);if(e){setError("فیش بارگذاری شد اما متصل نشد؛ دوباره بزن، درخواست تکراری ساخته نمی‌شود.");return}setDone(id);setRequestId("");setPath("");setFile(null);
 };
 return <main className="bank-support-page site-shell"><div className="site-frame">
  <SiteHeader compact onDonate={()=>document.getElementById("bank-transfer-card")?.scrollIntoView({behavior:"smooth"})} onQr={()=>{window.location.href="/#feed"}}/>
  <section className="bank-support-hero"><div className="bank-hero-orb orb-one"/><div className="bank-hero-orb orb-two"/><span className="bank-support-eyebrow"><HeartHandshake size={15}/> همراهی با فرهنگ‌نما</span><h1>یک همراهی ساده،<br/><em>یک قدم برای ادامهٔ راه.</em></h1><p>{bank?.donation_message||"مبلغ دلخواهت را کارت‌به‌کارت کن و تصویر فیش را همین‌جا برای بررسی مدیر بفرست."}</p><div className="bank-hero-foot"><span><ShieldCheck size={15}/> بررسی انسانی فیش‌ها</span><span><LockKeyhole size={15}/> رسید خصوصی</span></div></section>
  <div className="bank-support-grid" id="bank-transfer-card">
   <section className="bank-card-panel"><div className="bank-panel-heading"><span className="bank-heading-icon"><WalletCards size={21}/></span><div><small>مرحلهٔ اول</small><h2>انتقال وجه</h2></div><span className="bank-secure-pill"><ShieldCheck size={13}/> امن</span></div>
    {loading?<div className="bank-loading"><LoaderCircle className="spin" size={20}/> در حال دریافت اطلاعات کارت…</div>:hasBank?<><div className={"bank-card-visual bank-theme-"+getBankCardTheme(bank?.bank_name)}><div className="bank-card-top"><span className="bank-chip"/><span className="bank-card-bank">{bank?.bank_name}</span></div><div className="bank-card-number" dir="ltr">{card.replace(/(\d{4})(?=\d)/g,"$1  ")}</div><div className="bank-card-bottom"><div><small>به نام</small><b>{bank?.card_holder}</b></div><span className="bank-card-brand">فرهنگ‌نما</span></div></div>
    <button type="button" className={"bank-copy-button"+(copied?" is-copied":"")} onClick={()=>void copy()}><span className="bank-copy-icon">{copied?<CheckCircle2 size={20}/>:<Copy size={20}/>}</span><span><b>{copied?"شماره کارت کپی شد!":"کپی خودکار شماره کارت"}</b><small>{copied?"آمادهٔ انتقال در برنامهٔ بانکی":"با یک لمس، شماره کارت کپی می‌شود"}</small></span><span className="bank-copy-state">{copied?<Check size={18}/>:<Copy size={18}/>}</span><i className="bank-copy-sheen"/></button></>:<div className="bank-not-configured"><ShieldCheck size={25}/><b>اطلاعات کارت هنوز آماده نیست</b><p>مدیر باید نام بانک، نام صاحب کارت و شماره کارت را در پنل مدیریت ثبت کند.</p></div>}
    <div className="bank-transfer-note"><LockKeyhole size={16}/><p>فرهنگ‌نما رمز، CVV2 یا اطلاعات ورود بانکی نمی‌خواهد. انتقال را فقط در برنامهٔ رسمی بانک خودت انجام بده.</p></div>
   </section>
   <section className="bank-card-panel bank-receipt-panel"><div className="bank-panel-heading"><span className="bank-heading-icon receipt"><FileCheck2 size={21}/></span><div><small>مرحلهٔ دوم</small><h2>ارسال فیش برای مدیر</h2></div><span className="bank-private-pill">خصوصی</span></div>
    {done?<div className="bank-success-state"><span><CheckCircle2 size={34}/></span><h3>فیشت به صف بررسی رسید</h3><p>مدیر پس از تطبیق مبلغ و اطلاعات انتقال، نتیجه را در پنل مدیریت مشخص می‌کند.</p><div className="bank-tracking-code">کد پیگیری <b dir="ltr">{done.slice(0,8).toUpperCase()}</b></div><button type="button" className="bank-submit-button secondary" onClick={()=>{setDone("");setAmount("");setReference("");setMessage("")}}>ثبت حمایت دیگری</button></div>:!sessionLoading&&!user?<div className="bank-login-state"><LockKeyhole size={27}/><h3>برای ارسال فیش وارد شو</h3><p>فیش به پروندهٔ حساب خودت متصل می‌شود و فقط مدیر آن را می‌بیند.</p><Link href="/login?mode=signup" className="bank-submit-button">ورود یا عضویت <ArrowLeft size={16}/></Link></div>:<>
     <label className="bank-form-field"><span>مبلغ واریزی <small>تومان</small></span><input inputMode="numeric" dir="ltr" value={amount?money.format(sum):""} onChange={e=>setAmount(e.target.value.replace(/\D/g,""))} placeholder="مثلاً ۵۰۰٬۰۰۰"/></label>
     <label className="bank-form-field"><span>نام حامی <small>اختیاری</small></span><input value={name} maxLength={120} onChange={e=>setName(e.target.value)} placeholder="نامی که مدیر در فیش ببیند"/></label>
     <label className="bank-form-field"><span>شماره پیگیری تراکنش <small>اختیاری</small></span><input value={reference} maxLength={180} onChange={e=>setReference(e.target.value)} placeholder="در صورت وجود"/></label>
     <label className="bank-form-field"><span>پیام برای مدیر <small>اختیاری</small></span><textarea rows={2} maxLength={300} value={message} onChange={e=>setMessage(e.target.value)} placeholder="اگر نکته‌ای هست اینجا بنویس…"/></label>
     <label className={"bank-file-drop"+(file?" has-file":"")}><input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={choose}/><span className="bank-file-icon">{file?<FileCheck2 size={24}/>:<UploadCloud size={25}/>}</span><b>{file?file.name:"انتخاب تصویر یا PDF فیش"}</b><small>{file?(file.type==="application/pdf"?"سند PDF":"تصویر فیش")+" · "+(file.size/1024/1024).toFixed(2)+" MB":"JPG، PNG، WebP یا PDF · حداکثر ۸ مگابایت"}</small>{file&&<span className="bank-file-ready"><Check size={14}/> آمادهٔ ارسال</span>}</label>
     {error&&<p className="bank-form-error" role="alert">{error}</p>}
     <button type="button" className="bank-submit-button" disabled={busy||!hasBank||sum<1000||(!file&&!path)} onClick={()=>void submit()}>{busy?<><LoaderCircle size={17} className="spin"/> در حال ارسال امن فیش…</>:<><UploadCloud size={18}/> ارسال فیش برای بررسی مدیر <ArrowLeft size={16}/></>}</button>
     <p className="bank-form-footnote">فیش فقط در فضای خصوصی ذخیره می‌شود. ثبت درخواست به‌معنای تأیید پرداخت نیست و تأیید نهایی با مدیر است.</p>
    </>}
   </section>
  </div>
  <section className="bank-how-it-works"><div><b>۱</b><span><strong>کپی شماره کارت</strong><small>با یک لمس</small></span></div><div><b>۲</b><span><strong>انتقال مبلغ دلخواه</strong><small>از برنامهٔ بانکی خودت</small></span></div><div><b>۳</b><span><strong>ارسال فیش</strong><small>مدیر آن را خصوصی بررسی می‌کند</small></span></div></section>
  <footer className="bank-support-footer"><Link href="/transparency">گزارش شفافیت مالی <ArrowUpLeft size={14}/></Link><Link href="/support">پشتیبانی <ArrowUpLeft size={14}/></Link><Link href="/">بازگشت به روایت‌ها <ArrowUpLeft size={14}/></Link></footer>
 </div></main>;
}
