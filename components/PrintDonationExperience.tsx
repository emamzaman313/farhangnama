"use client";
import Link from "next/link";
import {useEffect,useMemo,useState} from "react";
import {ArrowLeft,ArrowUpLeft,Check,Copy,FileText,HeartHandshake,Minus,PackageCheck,Printer,ShieldCheck,Sparkles} from "lucide-react";
import {SiteHeader} from "@/components/SiteHeader";
import {useSession} from "@/components/Providers";
import {supabase} from "@/lib/supabase";
type Item={id:string;code:string;item_type:"paper"|"banner";size_code:string;size_label:string;title:string;description:string;print_mode:"mono"|"color"|"full_color";unit_label:string;unit_price_toman:number;sort_order:number};
type Campaign={id:string;title:string;purpose:string;target_toman:number|null};
type Bank={bank_name:string;card_holder:string;card_number:string;iban:string;donation_message:string};
const money=new Intl.NumberFormat("fa-IR");
const mode=(v:Item["print_mode"])=>v==="mono"?"سیاه‌وسفید":v==="color"?"رنگی":"تمام‌رنگی";
export function PrintDonationExperience(){
 const {user,profile,loading:sessionLoading}=useSession();
 const [items,setItems]=useState<Item[]>([]),[campaigns,setCampaigns]=useState<Campaign[]>([]),[bank,setBank]=useState<Bank|null>(null);
 const [qty,setQty]=useState<Record<string,number>>({}),[kind,setKind]=useState<"paper"|"banner">("paper"),[campaignId,setCampaignId]=useState("");
 const [donor,setDonor]=useState(""),[reference,setReference]=useState(""),[message,setMessage]=useState("");
 const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[copied,setCopied]=useState(false),[error,setError]=useState(""),[receipt,setReceipt]=useState("");
 useEffect(()=>{let alive=true;const load=async()=>{if(!supabase){setError("اتصال به سامانهٔ مالی برقرار نیست.");setLoading(false);return;}
 const [c,b,cp]=await Promise.all([
  supabase.from("print_support_catalog").select("id,code,item_type,size_code,size_label,title,description,print_mode,unit_label,unit_price_toman,sort_order").eq("is_active",true).gt("unit_price_toman",0).order("sort_order"),
  supabase.from("site_settings").select("bank_name,card_holder,card_number,iban,donation_message").eq("id",1).maybeSingle(),
  supabase.from("donation_campaigns").select("id,title,purpose,target_toman").eq("status","active").order("created_at",{ascending:false})
 ]);
 if(!alive)return;if(c.error)setError("فهرست اقلام چاپی بارگذاری نشد؛ اتصال پایگاه داده را بررسی کن.");else setItems((c.data||[]) as Item[]);
 if(b.data)setBank(b.data as Bank);if(cp.data)setCampaigns(cp.data as Campaign[]);setLoading(false);};void load();return()=>{alive=false;};},[]);
 useEffect(()=>{if(profile?.display_name)setDonor(profile.display_name);},[profile?.display_name]);
 const selected=useMemo(()=>items.map(item=>({item,quantity:qty[item.id]||0})).filter(x=>x.quantity>0),[items,qty]);
 const units=selected.reduce((s,x)=>s+x.quantity,0),total=selected.reduce((s,x)=>s+x.quantity*x.item.unit_price_toman,0);
 const papers=items.filter(x=>x.item_type==="paper"),banners=items.filter(x=>x.item_type==="banner"),shown=kind==="paper"?papers:banners;
 const card=(bank?.card_number||"").replace(/\D/g,""),hasBank=card.length>=16,selectedCampaign=campaigns.find(x=>x.id===campaignId);
 const setQuantity=(id:string,n:number)=>setQty(current=>{const next={...current};if(n<=0)delete next[id];else next[id]=Math.min(9999,Math.floor(n));return next;});
 const copy=async()=>{try{await navigator.clipboard.writeText(card);setCopied(true);window.setTimeout(()=>setCopied(false),1500);}catch{setError("کپی شماره کارت ممکن نشد؛ آن را دستی انتخاب کن.");}};
 const submit=async()=>{setError("");if(!user){setError("برای ثبت سفارش چاپ، ابتدا وارد حساب کاربری شو.");return;}if(!supabase||!selected.length||total<1000||!hasBank){setError("اطلاعات لازم برای ثبت سفارش هنوز کامل نیست.");return;}
 setBusy(true);const {data,error:rpcError}=await supabase.rpc("create_print_support_request",{p_items:selected.map(x=>({id:x.item.id,quantity:x.quantity})),p_donor_name:donor.trim(),p_message:message.trim(),p_transfer_reference:reference.trim(),p_campaign_id:campaignId||null});setBusy(false);
 if(rpcError){setError(rpcError.message.includes("unavailable")?"یکی از اقلام انتخابی دیگر فعال نیست؛ صفحه را تازه‌سازی کن.":"ثبت سفارش انجام نشد؛ دوباره تلاش کن.");return;}
 setReceipt(typeof data==="string"?data:String(data||""));setQty({});setReference("");setMessage("");
 };
 return <main className="print-donation-page site-shell"><div className="site-frame">
  <SiteHeader compact onDonate={()=>document.getElementById("print-items")?.scrollIntoView({behavior:"smooth"})} onQr={()=>{window.location.href="/#feed";}}/>
  <section className="print-hero"><div className="print-hero-copy"><span className="print-eyebrow"><HeartHandshake size={15}/> حمایتِ ملموس از کار فرهنگی</span>
   <h1>تو تعداد را انتخاب کن؛<br/><em>اثرِ حمایتت را ببین.</em></h1>
   <p>{bank?.donation_message||"به‌جای انتخاب یک مبلغ نامشخص، خودت انتخاب کن چند برگ تراکت یا چند بنر به جریان کار فرهنگی اضافه شود."}</p>
   <div className="print-hero-actions"><a className="print-primary-cta" href="#print-items">انتخاب اقلام چاپی <ArrowLeft size={17}/></a><Link className="print-secondary-cta" href="/transparency">دیدن گزارش شفاف مالی <ArrowUpLeft size={15}/></Link></div>
   <div className="print-hero-points"><span><Check size={14}/> قیمت هر قلم روشن</span><span><Check size={14}/> محاسبهٔ زندهٔ جمع سفارش</span><span><Check size={14}/> ثبت با جزئیات اقلام</span></div></div>
   <div className="print-hero-art" aria-hidden="true"><div className="print-orbit orbit-a"/><div className="print-orbit orbit-b"/>
    <div className="mock-banner"><small>فرهنگ‌نما · روایتِ کارهای خوب</small><strong>روشنایی<br/>از قدم‌های کوچک</strong><span>یک همراهی، یک اثر</span></div>
    <div className="mock-paper paper-back"><b>A4</b><span>چاپِ آگاهی</span></div><div className="mock-paper paper-front"><b>A5</b><span>همراهِ فرهنگ</span><small>هر برگ، یک پیام</small></div><div className="mock-sticker"><Sparkles size={14}/> انتخاب با توست</div></div>
   <div className="print-hero-foot"><div><b>کاغذ و تراکت</b><small>A5 تا A3</small></div><div><b>بنرهای چاپی</b><small>اندازه‌های کاربردی</small></div><div><b>حساب‌وکتاب روشن</b><small>تا آخرین تومان</small></div></div>
  </section>
  <section className="print-intro" id="print-items"><div><span className="print-kicker">کاتالوگ حمایت</span><h2>حمایتت را به یک قلم چاپی تبدیل کن</h2><p>اندازه، نوع چاپ و تعداد را مشخص کن؛ جمع کل همان‌جا برایت محاسبه می‌شود.</p></div><div className="print-total-chip"><span>جمع انتخاب‌های تو</span><strong>{money.format(total)} <small>تومان</small></strong><small>{money.format(units)} واحد چاپی</small></div></section>
  <div className="print-layout"><section className="print-catalog"><div className="print-tabs" role="tablist" aria-label="نوع اقلام چاپی">
    <button type="button" className={kind==="paper"?"active":""} onClick={()=>setKind("paper")} role="tab" aria-selected={kind==="paper"}><FileText size={17}/> کاغذ و تراکت <small>{money.format(papers.length)} مدل</small></button>
    <button type="button" className={kind==="banner"?"active":""} onClick={()=>setKind("banner")} role="tab" aria-selected={kind==="banner"}><Printer size={17}/> بنر و پوستر <small>{money.format(banners.length)} مدل</small></button>
   </div>
   {loading?<div className="print-empty">در حال دریافت فهرست چاپ…</div>:error&&!items.length?<div className="print-empty">{error}</div>:!shown.length?<div className="print-empty"><div className="empty-paper-stack"><i/><i/><i/></div><span className="print-kicker">در حال آماده‌سازی فهرست چاپ</span><h3>انتخاب‌ها به‌زودی آماده‌اند</h3><p>مدل‌های پایهٔ A5، A4، A3 و چند اندازهٔ بنر در پنل مدیریت تعریف می‌شوند. پس از ثبت قیمت واقعی و فعال‌سازی، در اینجا دیده می‌شوند.</p></div>:<div className="print-item-grid">
    {shown.map(item=>{const n=qty[item.id]||0;return <article className={"print-item-card"+(n?" selected":"")} key={item.id}>
     <div className={"print-item-art "+item.item_type+" "+item.size_code.toLowerCase().replace(/[^a-z0-9]/g,"")}><span>فرهنگ‌نما</span><b>{item.size_code}</b><small>{item.item_type==="paper"?"PAPER / PRINT":"CULTURAL BANNER"}</small></div>
     <div className="print-item-copy"><div className="print-item-label"><span>{item.size_label}</span><small>{mode(item.print_mode)}</small></div><h3>{item.title}</h3><p>{item.description}</p>
      <div className="print-price"><b>{money.format(item.unit_price_toman)}</b><small>تومان / {item.unit_label}</small></div>
      <div className="print-qty"><button type="button" aria-label="افزایش تعداد" onClick={()=>setQuantity(item.id,n+1)}>+</button><output>{money.format(n)}</output><button type="button" aria-label="کاهش تعداد" disabled={!n} onClick={()=>setQuantity(item.id,n-1)}><Minus size={14}/></button><small>{n?"در سبد حمایت":"افزودن"}</small></div>
     </div></article>;})}</div>}
   </section>
   <aside className="print-order"><section className="print-order-card"><div className="print-order-heading"><span><PackageCheck size={19}/></span><div><small>سبد حمایت</small><h2>خلاصهٔ سفارش</h2></div><b>{money.format(units)}</b></div>
    {!selected.length?<div className="print-order-empty">هنوز قلمی انتخاب نکرده‌ای.<small>از کارت‌های کاغذ و بنر، تعداد دلخواه را اضافه کن.</small></div>:<div className="print-order-lines">{selected.map(x=><div key={x.item.id}><span>{x.item.title}<small>{money.format(x.quantity)} {x.item.unit_label} × {money.format(x.item.unit_price_toman)}</small></span><b>{money.format(x.quantity*x.item.unit_price_toman)} <small>تومان</small></b></div>)}</div>}
    {campaigns.length>0&&<label className="print-field"><span>این حمایت برای کدام کمپین است؟</span><select value={campaignId} onChange={e=>setCampaignId(e.target.value)}><option value="">حمایت عمومی از چاپ</option>{campaigns.map(x=><option key={x.id} value={x.id}>{x.title}</option>)}</select></label>}
    {selectedCampaign&&<p className="print-campaign-purpose">{selectedCampaign.purpose}</p>}<div className="print-order-sum"><span>مبلغ کل سفارش</span><b>{money.format(total)} <small>تومان</small></b></div>
   </section>
   <section className="print-payment-card"><div className="print-payment-title"><ShieldCheck size={18}/><div><b>انتقال بانکی و ثبت سفارش</b><small>پرداخت آنلاین در این نسخه فعال نیست.</small></div></div>
    {hasBank?<><small className="print-bank-label">{bank?.bank_name||"شماره کارت جهت انتقال"}</small><div className="print-card-number" dir="ltr">{card.replace(/(\d{4})(?=\d)/g,"$1  ")}</div><div className="print-bank-meta"><span>به نام <b>{bank?.card_holder||"صاحب حساب"}</b></span>{bank?.iban&&<span>شبا <b dir="ltr">{bank.iban}</b></span>}</div><button className="print-copy-card" type="button" onClick={()=>void copy()}>{copied?<Check size={14}/>:<Copy size={14}/>} {copied?"کپی شد":"کپی شماره کارت"}</button></>:<div className="print-bank-pending"><ShieldCheck size={20}/><p>مدیریت هنوز اطلاعات بانکی را تکمیل نکرده است. تا آن زمان می‌توانی اقلام را ببینی، اما ثبت سفارش نهایی فعال نیست.</p></div>}
    {!sessionLoading&&!user&&<div className="print-login-note"><p>برای ثبت و پیگیری سفارش، وارد حساب کاربری شو.</p><Link className="print-primary-cta full" href="/login?mode=signup">ورود یا عضویت <ArrowLeft size={15}/></Link></div>}
    {user&&(receipt?<div className="print-receipt"><span><Check size={23}/></span><b>سفارش چاپی ثبت شد</b><p>درخواست با وضعیت «در انتظار انتقال» ثبت شد؛ تأیید نهایی پس از بررسی بانکی انجام می‌شود.</p><small>شناسهٔ پیگیری: <code>{receipt.slice(0,12)}</code></small><Link href="/account">رفتن به حساب کاربری <ArrowUpLeft size={14}/></Link></div>:<div className="print-order-form">
     <label className="print-field"><span>نام حامی</span><input value={donor} maxLength={120} onChange={e=>setDonor(e.target.value)} placeholder="نام دلخواه برای ثبت سفارش"/></label>
     <label className="print-field"><span>شماره پیگیری بانکی <small>پس از انتقال</small></span><input value={reference} maxLength={180} onChange={e=>setReference(e.target.value)} placeholder="در صورت داشتن، وارد کن"/></label>
     <label className="print-field"><span>پیام همراهی <small>اختیاری</small></span><textarea rows={2} maxLength={500} value={message} onChange={e=>setMessage(e.target.value)} placeholder="یک پیام کوتاه برای تیم فرهنگ‌نما..."/></label>
     {error&&<p className="print-error" role="alert">{error}</p>}
     <button className="print-submit" type="button" disabled={busy||!selected.length||total<1000||!hasBank} onClick={()=>void submit()}>{busy?"در حال ثبت سفارش…":<>ثبت سفارشِ {money.format(total)} تومان <ArrowLeft size={15}/></>}</button>
     <p className="print-terms">پس از ثبت، درخواست «در انتظار انتقال» می‌ماند و فقط پس از تطبیق واقعی بانکی تأیید می‌شود.</p>
    </div>)}
   </section></aside>
  </div>
  <section className="print-process"><div><b>۱</b><strong>انتخاب اندازه و نوع چاپ</strong><small>تعداد هر قلم را مشخص می‌کنی.</small></div><div><b>۲</b><strong>دیدن جمع دقیق</strong><small>قیمت‌ها از فهرست مدیر خوانده می‌شوند.</small></div><div><b>۳</b><strong>ثبت و تطبیق</strong><small>مدیر انتقال بانکی را بررسی می‌کند.</small></div></section>
  <footer className="print-footer"><Link href="/">بازگشت به روایت‌ها <ArrowUpLeft size={14}/></Link><Link href="/support">ارتباط با پشتیبانی <ArrowUpLeft size={14}/></Link><Link href="/transparency">شفافیت مالی <ArrowUpLeft size={14}/></Link></footer>
 </div></main>;
}
