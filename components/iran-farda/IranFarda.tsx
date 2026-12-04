"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import {
  ArrowLeft, ArrowUpLeft, BookOpen, Building2, Compass, FlaskConical, GraduationCap,
  Handshake, HeartHandshake, Lightbulb, MapPin, MessageCircle, Mountain, Search,
  ShieldCheck, Sparkles, Target, UsersRound, Landmark, Archive, CheckCircle2,
  Plus, Send, ExternalLink, History, RefreshCw, FileText
} from "lucide-react";
import { useSession } from "@/components/Providers";
import { SiteHeader } from "@/components/SiteHeader";
import { MemberSignInGate } from "@/components/MemberPageFrame";
import { supabase } from "@/lib/supabase";
import {
  IDEA_CATEGORIES, IRAN_PROVINCES, IDEA_STATUS_LABELS, categoryLabel, normalizeIranFardaText
} from "./iran-farda.constants";
import { IranFardaMap } from "./IranFardaMap";
import styles from "./IranFarda.module.css";

type Idea = {
  id: string;
  author_id: string;
  title: string;
  summary: string;
  problem: string;
  proposal: string;
  category: string;
  province: string | null;
  city: string | null;
  visibility: "private" | "public";
  status: string;
  version: number;
  review_note?: string | null;
  published_at?: string | null;
  created_at: string;
  updated_at?: string;
};
type Evidence = { id: string; title: string; url: string; note: string; created_at: string };
type Comment = { id: string; content: string; created_at: string; author_id: string };
type Version = { id: string; revision: number; created_at: string };

function dateLabel(value: string) {
  return new Date(value).toLocaleDateString("fa-IR", { year: "numeric", month: "long", day: "numeric" });
}
function Shell({ children, active }: { children: ReactNode; active: string }) {
  const { role } = useSession();
  const tabs = [
    { href: "/iran-farda", label: "خانه" },
    { href: "/iran-farda/city", label: "شهر آرمانی من" },
    { href: "/iran-farda/map", label: "نقشهٔ ایران" },
    { href: "/iran-farda/ideas", label: "ایده‌ها" },
    { href: "/iran-farda/profile", label: "ایده‌های من" },
    { href: "/projects", label: "پروژه‌ها" },
    { href: "/polls", label: "صدای مردم" },
    ...(role === "admin" ? [{ href: "/iran-farda/admin", label: "بازبینی" }] : []),
  ];
  return <main className={styles.page}><div className={styles.frame}>
    <div className={styles.header}><SiteHeader compact onDonate={() => { window.location.href = "/donate"; }} onQr={() => { window.location.href = "/"; }} /></div>
    <section className={styles.brandHero}>
      <span className={styles.kicker}><Sparkles size={15}/> یک جهان مشارکتی برای ساخت آینده</span>
      <h1>ایرانِ فردا</h1>
      <p>آینده را فقط تصور نکنیم؛ با هم طراحی‌اش کنیم. ایده‌ها، نیازهای محلی و راه‌حل‌ها را با گفت‌وگوی محترمانه، شواهد و همکاری کنار هم می‌گذاریم.</p>
      <div className={styles.heroActions}>
        <Link className={styles.buttonSecondary} href="/iran-farda/ideas/new"><Plus size={16}/> ثبت یک ایده</Link>
        <Link className={styles.buttonPrimary} href="/iran-farda/map"><MapPin size={16}/> دیدن نقشهٔ ایران</Link>
      </div>
    </section>
    <nav className={styles.nav} aria-label="بخش‌های ایرانِ فردا">
      {tabs.map((tab) => <Link key={tab.href} href={tab.href} className={active === tab.href ? styles.navActive : ""} aria-current={active === tab.href ? "page" : undefined}>{tab.label}</Link>)}
    </nav>
    {children}
    <footer className={styles.footerNote}>
      ایرانِ فردا یک بستر مستقل مدنی، آموزشی و پژوهشی است؛ نمایندهٔ رسمی مردم یا نهاد تصمیم‌گیر کشور نیست. هر طرح و نتیجه باید همراه با شواهد، محدودیت‌ها و وضعیت بررسی آن خوانده شود. انتشار یک ایده به‌معنای تأیید رسمی یا تضمین اجرای آن نیست.
    </footer>
  </div></main>;
}

export function IranFardaHome() {
  const [ideaCount, setIdeaCount] = useState<number | null>(null);
  const [latest, setLatest] = useState<Idea[]>([]);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    if (!supabase) { setError("اتصال داده هنوز تنظیم نشده است."); return; }
    const [countResult, listResult] = await Promise.all([
      supabase.from("future_ideas").select("id", { count: "exact", head: true }).eq("visibility", "public").eq("status", "published"),
      supabase.from("future_ideas").select("id,author_id,title,summary,problem,proposal,category,province,city,visibility,status,version,created_at,published_at").eq("visibility", "public").eq("status", "published").order("published_at", { ascending: false }).limit(3),
    ]);
    if (countResult.error || listResult.error) { setError("اطلاعات مشارکت فعلاً بارگذاری نشد. دوباره تلاش کن."); return; }
    setIdeaCount(countResult.count ?? 0);
    setLatest((listResult.data || []) as Idea[]);
    setError("");
  }, []);
  useEffect(() => { void load(); }, [load]);

  const realms = [
    { title: "شهر آرمانی من", description: "ساخت سه‌بعدی شهر، توسعه محله‌ها و بررسی اثر تصمیم‌های شهری در محیط آزمایشی.", status: "نسخهٔ آزمایشی", active: true, href: "/iran-farda/city", Icon: Building2 },
    { title: "مجلس اندیشه", description: "گفت‌وگوی ساختاریافته، نقد استدلال و بررسی شواهد.", status: "فاز دوم", active: false, Icon: Landmark },
    { title: "اتاق آینده‌پژوهی", description: "ساخت و مقایسهٔ سناریوها، فرض‌ها و پیامدهای احتمالی.", status: "فاز سوم", active: false, Icon: Compass },
    { title: "نمایشگاه ایرانِ فردا", description: "نمایش طرح‌ها و نمونه‌های بررسی‌شده با تاریخچهٔ روشن.", status: "فاز دوم", active: false, Icon: Mountain },
    { title: "نقشه آرزوهای ایران", description: "دیدن نیازها و ایده‌های عمومی بر پایهٔ استان.", status: "فعال", active: true, href: "/iran-farda/map", Icon: MapPin },
    { title: "آزمایشگاه ایده‌ها", description: "تبدیل مسئله و فکر خام به طرحی روشن و قابل نقد.", status: "فعال", active: true, href: "/iran-farda/ideas", Icon: FlaskConical },
    { title: "کارگاه ساخت آینده", description: "پروژه‌ها و وظایف گروهی در زیرساخت موجود فرهنگ‌نما.", status: "متصل به پروژه‌ها", active: true, href: "/projects", Icon: Handshake },
    { title: "دانشگاه آینده", description: "مسیرهای یادگیری تفکر نقادانه، پژوهش و نوآوری.", status: "فاز چهارم", active: false, Icon: GraduationCap },
    { title: "صدای مردم", description: "نظرسنجی‌های واقعی و نمایش شفاف روش و محدودیت نمونه.", status: "متصل به نظرسنجی‌ها", active: true, href: "/polls", Icon: MessageCircle },
    { title: "حافظه ایرانِ فردا", description: "بازیابی نسخه‌ها، منابع و تصمیم‌های ثبت‌شده.", status: "فاز چهارم", active: false, Icon: Archive },
  ];

  return <Shell active="/iran-farda">
    <section className={styles.statGrid} aria-label="آمار واقعی ایرانِ فردا">
      <div className={styles.stat}><strong>{ideaCount === null ? "—" : ideaCount.toLocaleString("fa-IR")}</strong><span>ایدهٔ عمومی منتشرشده</span></div>
      <div className={styles.stat}><strong>۳۱</strong><span>استان در نقشهٔ تعاملی</span></div>
      <div className={styles.stat}><strong>۱</strong><span>اصل مشترک: شواهد و گفت‌وگو</span></div>
    </section>
    {error && <p className={styles.alert} role="alert">{error}</p>}
    <section className={styles.section}>
      <div className={styles.sectionHead}><div><h2>ده قلمرو ایرانِ فردا</h2><p>قلمروهای فعال از همین‌جا به ابزارهای واقعی می‌رسند؛ مراحل دیگر در نقشهٔ راه مشخص‌اند.</p></div></div>
      <div className={styles.grid3}>
        {realms.map(({ title, description, status, active, href, Icon }) => {
          const card = <><span className={styles.realmIcon}><Icon size={20}/></span><h3>{title}</h3><p>{description}</p><div className={styles.realmFoot}><span className={styles.statusPill + (active ? "" : " " + styles.plannedPill)}>{status}</span>{active && <ArrowLeft size={15}/>}</div></>;
          return active && href ? <Link href={href} className={styles.realmCard} key={title}>{card}</Link> : <article className={styles.realmCard} key={title}>{card}</article>;
        })}
      </div>
    </section>
    <section className={styles.section}>
      <div className={styles.sectionHead}><div><h2>نقشهٔ آرزوهای ایران</h2><p>استانی را انتخاب کن تا ایده‌های عمومی ثبت‌شده در آن منطقه را ببینی.</p></div><Link className={styles.textLink} href="/iran-farda/map">بازکردن نقشه <ArrowLeft size={14}/></Link></div>
      <div className={styles.panel}><div className={styles.mapPanel}>
        <IranFardaMap onSelect={(province) => { window.location.href = "/iran-farda/map?province=" + encodeURIComponent(province); }} />
        <div className={styles.mapIntro}><span className={styles.kicker}><MapPin size={14}/> از محله تا ایران</span><h2>هر استان، یک چشم‌انداز</h2><p>مسائل و پیشنهادها فقط با انتخاب آگاهانهٔ استان و در صورت تمایل شهر ثبت می‌شوند. سامانه موقعیت دقیق دستگاه یا نشانی خانه را دریافت نمی‌کند.</p><Link href="/iran-farda/ideas/new" className={styles.buttonPrimary}><Plus size={15}/> ثبت مسئله یا پیشنهاد</Link></div>
      </div></div>
    </section>
    <section className={styles.section}>
      <div className={styles.sectionHead}><div><h2>تازه‌ترین ایده‌های منتشرشده</h2><p>فقط مواردی نمایش داده می‌شوند که صاحب ایده انتشار عمومی را انتخاب کرده و بازبینی شده‌اند.</p></div><Link href="/iran-farda/ideas" className={styles.textLink}>همهٔ ایده‌ها <ArrowLeft size={14}/></Link></div>
      {latest.length ? <div className={styles.grid3}>{latest.map((idea) => <IdeaCard key={idea.id} idea={idea}/>)}</div> : <div className={styles.empty}><Lightbulb size={24}/><strong>هنوز ایدهٔ عمومی منتشر نشده است</strong><p>با ثبت یک پیشنهاد روشن و مستند، نخستین گام مشارکت را بردار.</p><Link className={styles.buttonPrimary} href="/iran-farda/ideas/new">ثبت ایده</Link></div>}
    </section>
    <section className={styles.grid2}>
      <div className={styles.panel}><span className={styles.realmIcon}><ShieldCheck size={19}/></span><h3>شفافیت و اعتماد</h3><p>دیدگاه، فرضیه، منبع و نتیجهٔ بررسی در بخش‌های جداگانه ثبت می‌شوند. رأی و پسند به‌تنهایی معیار حقیقت نیست.</p></div>
      <div className={styles.panel}><span className={styles.realmIcon}><UsersRound size={19}/></span><h3>برای همهٔ مردم</h3><p>مشارکت با دیدگاه‌های متفاوت آزاد است؛ احترام، استدلال و پرهیز از انتشار اطلاعات شخصی شرط گفت‌وگوی امن است.</p></div>
    </section>
  </Shell>;
}

function IdeaCard({ idea }: { idea: Idea }) {
  return <article className={styles.ideaCard}>
    <div className={styles.ideaMeta}><span>{categoryLabel(idea.category)}</span>{idea.province && <span><MapPin size={12}/>{idea.province}</span>}<span>{dateLabel(idea.published_at || idea.created_at)}</span></div>
    <h3><Link href={"/iran-farda/ideas/" + idea.id}>{idea.title}</Link></h3>
    <p>{idea.summary}</p>
    <div className={styles.realmFoot}><span className={styles.statusPill}>منتشرشده</span><Link className={styles.textLink} href={"/iran-farda/ideas/" + idea.id}>بررسی ایده <ArrowLeft size={13}/></Link></div>
  </article>;
}

export function IranFardaIdeas({ initialProvince = "" }: { initialProvince?: string }) {
  const [ideas, setIdeas] = useState<Idea[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [province, setProvince] = useState(initialProvince);
  const load = useCallback(async () => {
    if (!supabase) { setError("اتصال پایگاه داده تنظیم نشده است."); setLoading(false); return; }
    setLoading(true);
    let request = supabase.from("future_ideas").select("id,author_id,title,summary,problem,proposal,category,province,city,visibility,status,version,created_at,published_at").eq("visibility", "public").eq("status", "published").order("published_at", { ascending: false }).limit(100);
    if (initialProvince) request = request.eq("province", initialProvince);
    const result = await request;
    if (result.error) { setError("دریافت ایده‌ها انجام نشد. اتصال را بررسی و دوباره تلاش کن."); setIdeas([]); }
    else { setIdeas((result.data || []) as Idea[]); setError(""); }
    setLoading(false);
  }, [initialProvince]);
  useEffect(() => { void load(); }, [load]);
  const visible = useMemo(() => {
    const q = normalizeIranFardaText(query);
    return ideas.filter((idea) =>
      (!category || idea.category === category) &&
      (!province || idea.province === province) &&
      (!q || normalizeIranFardaText([idea.title, idea.summary, idea.problem, idea.proposal, idea.city || "", idea.province || ""].join(" ")).includes(q))
    );
  }, [ideas, query, category, province]);
  return <Shell active="/iran-farda/ideas">
    <section className={styles.section}>
      <div className={styles.sectionHead}><div><h2>ایده‌های ایرانِ فردا</h2><p>فهرست زیر از دادهٔ واقعی پایگاه داده خوانده می‌شود؛ پیش‌نویس‌ها و ایده‌های خصوصی نمایش داده نمی‌شوند.</p></div><Link className={styles.buttonPrimary} href="/iran-farda/ideas/new"><Plus size={15}/> ثبت ایده</Link></div>
      <div className={styles.filterBar}>
        <label><span className="sr-only">جست‌وجو در ایده‌ها</span><input className={styles.searchInput} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="جست‌وجوی مسئله، راه‌حل یا شهر…"/></label>
        <select className={styles.searchInput} aria-label="دسته‌بندی" value={category} onChange={(e) => setCategory(e.target.value)}><option value="">همهٔ موضوعات</option>{IDEA_CATEGORIES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select>
        <select className={styles.searchInput} aria-label="استان" value={province} onChange={(e) => setProvince(e.target.value)}><option value="">همهٔ استان‌ها</option>{IRAN_PROVINCES.map((item) => <option key={item} value={item}>{item}</option>)}</select>
      </div>
      {error && <p className={styles.alert} role="alert">{error} <button type="button" className={styles.textLink} onClick={() => void load()}><RefreshCw size={13}/> تلاش دوباره</button></p>}
      {loading ? <div className={styles.loading} role="status">در حال دریافت ایده‌ها…</div> : visible.length ? <div className={styles.grid2}>{visible.map((idea) => <IdeaCard key={idea.id} idea={idea}/>)}</div> : <div className={styles.empty}><Search size={22}/><strong>ایده‌ای با این فیلترها پیدا نشد</strong><p>فیلترها را تغییر بده یا نخستین ایده را ثبت کن. نبود نتیجه به‌معنای نبود مسئله در آن استان نیست.</p><button className={styles.buttonQuiet} type="button" onClick={() => {setQuery("");setCategory("");setProvince("");}}>پاک‌کردن فیلترها</button></div>}
    </section>
  </Shell>;
}

export function IranFardaMapWorkspace({ initialProvince = "" }: { initialProvince?: string }) {
  const [province, setProvince] = useState(initialProvince);
  const [ideas, setIdeas] = useState<Idea[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => { setProvince(initialProvince); }, [initialProvince]);
  useEffect(() => {
    if (!supabase) { setError("اتصال پایگاه داده تنظیم نشده است."); return; }
    let active = true;
    setLoading(true);
    let request = supabase.from("future_ideas").select("id,author_id,title,summary,problem,proposal,category,province,city,visibility,status,version,created_at,published_at").eq("visibility", "public").eq("status", "published").order("published_at", { ascending: false }).limit(30);
    if (province) request = request.eq("province", province);
    void request.then((result) => {
      if (!active) return;
      if (result.error) { setError("اطلاعات منطقه بارگذاری نشد."); setIdeas([]); }
      else { setError(""); setIdeas((result.data || []) as Idea[]); }
      setLoading(false);
    });
    return () => { active = false; };
  }, [province]);
  return <Shell active="/iran-farda/map">
    <section className={styles.section}>
      <div className={styles.sectionHead}><div><h2>نقشهٔ آرزوهای ایران</h2><p>استان موردنظر را انتخاب کن؛ فقط ایده‌های عمومیِ منتشرشده در آن منطقه نشان داده می‌شوند.</p></div></div>
      <div className={styles.panel}><div className={styles.mapPanel}>
        <IranFardaMap selectedProvince={province} onSelect={setProvince}/>
        <div className={styles.mapIntro}><h2>{province || "همهٔ ایران"}</h2><p>موقعیت با انتخاب استان و شهر اختیاری ثبت می‌شود. هیچ مختصات GPS یا نشانی دقیق از کاربر درخواست نمی‌شود.</p><button type="button" className={styles.buttonQuiet} onClick={() => setProvince("")}>نمایش همهٔ استان‌ها</button><div className={styles.stat} style={{marginTop:12}}><strong>{ideas.length.toLocaleString("fa-IR")}</strong><span>ایدهٔ عمومی در این نمای محدودشده</span></div><Link href={"/iran-farda/ideas/new" + (province ? "?province=" + encodeURIComponent(province) : "")} className={styles.buttonPrimary} style={{marginTop:12}}><Plus size={15}/> ثبت ایده برای این منطقه</Link></div>
      </div></div>
      <div className={styles.sectionHead} style={{marginTop:22}}><div><h2>ایده‌های {province || "ایران"}</h2></div></div>
      {error && <p className={styles.alert} role="alert">{error}</p>}
      {loading ? <div className={styles.loading}>در حال دریافت…</div> : ideas.length ? <div className={styles.grid2}>{ideas.map((idea) => <IdeaCard key={idea.id} idea={idea}/>)}</div> : <div className={styles.empty}><MapPin size={22}/><strong>دادهٔ عمومی برای این انتخاب ثبت نشده است</strong><p>این فقط وضعیت داده‌های منتشرشده در سامانه است و به‌معنای نبود نیاز یا ایده در منطقه نیست.</p></div>}
    </section>
  </Shell>;
}

export function IranFardaIdeaForm() {
  const { user, loading: authLoading } = useSession();
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [summary, setSummary] = useState("");
  const [problem, setProblem] = useState("");
  const [proposal, setProposal] = useState("");
  const [category, setCategory] = useState<string>("other");
  const [province, setProvince] = useState("");
  const [city, setCity] = useState("");
  const [visibility, setVisibility] = useState<"private" | "public">("private");
  const [submission, setSubmission] = useState<"draft" | "submitted">("submitted");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (authLoading) return <Shell active="/iran-farda/ideas"><div className={styles.loading}>در حال بررسی حساب…</div></Shell>;
  if (!user) return <Shell active="/iran-farda/ideas"><MemberSignInGate title="برای ثبت ایده وارد حساب شو"/></Shell>;

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!supabase || !user) return;
    setBusy(true); setError("");
    const result = await supabase.from("future_ideas").insert({
      author_id: user.id, title: title.trim(), summary: summary.trim(), problem: problem.trim(),
      proposal: proposal.trim(), category, province: province || null, city: city.trim() || null,
      visibility, status: submission,
    }).select("id").single();
    setBusy(false);
    if (result.error || !result.data?.id) { setError("ثبت ایده انجام نشد. اطلاعات را بررسی کن و دوباره تلاش کن."); return; }
    router.push("/iran-farda/ideas/" + result.data.id);
  };

  return <Shell active="/iran-farda/ideas">
    <section className={styles.section}>
      <div className={styles.sectionHead}><div><h2>ثبت ایده یا مسئله</h2><p>برای ایدهٔ قابل بررسی، مسئله را روشن و راه‌حل را از فرض‌ها و شواهد جدا کن.</p></div></div>
      <form className={styles.panel} onSubmit={(event) => void save(event)}>
        <div className={styles.formGrid}>
          <div className={styles.field + " " + styles.fieldFull}><label htmlFor="future-title">عنوان ایده</label><input id="future-title" required minLength={4} maxLength={180} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="مثلاً: مسیر امن پیاده‌روی تا مدرسه"/></div>
          <div className={styles.field + " " + styles.fieldFull}><label htmlFor="future-summary">خلاصهٔ کوتاه</label><textarea id="future-summary" required minLength={20} maxLength={600} rows={3} value={summary} onChange={(e) => setSummary(e.target.value)} placeholder="در چند جمله بگو ایده چیست و چه تغییری پیشنهاد می‌کند."/></div>
          <div className={styles.field + " " + styles.fieldFull}><label htmlFor="future-problem">مسئله‌ای که می‌خواهی حل شود</label><textarea id="future-problem" required minLength={10} maxLength={5000} value={problem} onChange={(e) => setProblem(e.target.value)} placeholder="مسئله را دقیق توصیف کن. اگر آمار یا تجربه‌ای داری، منبع یا محدودیت آن را هم بنویس."/></div>
          <div className={styles.field + " " + styles.fieldFull}><label htmlFor="future-proposal">پیشنهاد یا راه‌حل اولیه</label><textarea id="future-proposal" required minLength={10} maxLength={8000} value={proposal} onChange={(e) => setProposal(e.target.value)} placeholder="راه‌حل پیشنهادی، مخاطبان و گام‌های اولیه را توضیح بده."/></div>
          <div className={styles.field}><label htmlFor="future-category">حوزهٔ موضوعی</label><select id="future-category" value={category} onChange={(e) => setCategory(e.target.value)}>{IDEA_CATEGORIES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></div>
          <div className={styles.field}><label htmlFor="future-province">استان (اختیاری)</label><select id="future-province" value={province} onChange={(e) => setProvince(e.target.value)}><option value="">ملی یا بدون منطقهٔ مشخص</option>{IRAN_PROVINCES.map((item) => <option key={item} value={item}>{item}</option>)}</select></div>
          <div className={styles.field}><label htmlFor="future-city">شهر (اختیاری)</label><input id="future-city" maxLength={80} value={city} onChange={(e) => setCity(e.target.value)} placeholder="نام شهر، بدون نشانی دقیق"/><small>نشانی خانه، مختصات GPS یا اطلاعات تماس را اینجا ننویس.</small></div>
          <div className={styles.field}><label htmlFor="future-visibility">حریم انتشار</label><select id="future-visibility" value={visibility} onChange={(e) => setVisibility(e.target.value as "private" | "public")}><option value="private">خصوصی؛ فقط من و بازبین مجاز</option><option value="public">قابل انتشار عمومی پس از بازبینی</option></select></div>
          <div className={styles.field}><label htmlFor="future-submit">وضعیت ثبت</label><select id="future-submit" value={submission} onChange={(e) => setSubmission(e.target.value as "draft" | "submitted")}><option value="draft">ذخیره به‌صورت پیش‌نویس</option><option value="submitted">ارسال برای بازبینی</option></select></div>
        </div>
        <p className={styles.footerNote}>اگر «عمومی» را انتخاب کنی، ایده پس از تأیید بازبین قابل مشاهده می‌شود. انتخاب «ارسال برای بازبینی» به‌معنای انتشار یا تأیید نیست.</p>
        {error && <p className={styles.alert} role="alert">{error}</p>}
        <div className={styles.heroActions}><button type="submit" className={styles.buttonPrimary} disabled={busy}><Send size={15}/>{busy ? "در حال ثبت…" : submission === "submitted" ? "ثبت و ارسال برای بازبینی" : "ذخیرهٔ پیش‌نویس"}</button><Link className={styles.buttonQuiet} href="/iran-farda/ideas">انصراف</Link></div>
      </form>
    </section>
  </Shell>;
}

export function IranFardaIdeaDetail({ ideaId }: { ideaId: string }) {
  const { user, role } = useSession();
  const [idea, setIdea] = useState<Idea | null>(null);
  const [authorName, setAuthorName] = useState("");
  const [evidence, setEvidence] = useState<Evidence[]>([]);
  const [comments, setComments] = useState<Comment[]>([]);
  const [versions, setVersions] = useState<Version[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState("");
  const [summary, setSummary] = useState("");
  const [problem, setProblem] = useState("");
  const [proposal, setProposal] = useState("");
  const [category, setCategory] = useState("other");
  const [province, setProvince] = useState("");
  const [city, setCity] = useState("");
  const [visibility, setVisibility] = useState<"private" | "public">("private");
  const [comment, setComment] = useState("");
  const [sourceTitle, setSourceTitle] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [sourceNote, setSourceNote] = useState("");

  const load = useCallback(async () => {
    if (!supabase) { setError("اتصال پایگاه داده تنظیم نشده است."); setLoading(false); return; }
    setLoading(true);
    const result = await supabase.from("future_ideas").select("*").eq("id", ideaId).maybeSingle();
    if (result.error || !result.data) { setError("این ایده پیدا نشد یا برای حساب فعلی قابل مشاهده نیست."); setIdea(null); setLoading(false); return; }
    const row = result.data as Idea;
    const [profileResult, evidenceResult, commentResult, versionResult] = await Promise.all([
      supabase.from("profiles").select("display_name").eq("id", row.author_id).maybeSingle(),
      supabase.from("future_evidence").select("id,title,url,note,created_at").eq("idea_id", ideaId).order("created_at", { ascending: false }),
      supabase.from("future_comments").select("id,content,created_at,author_id").eq("idea_id", ideaId).order("created_at", { ascending: true }).limit(100),
      supabase.from("future_idea_versions").select("id,revision,created_at").eq("idea_id", ideaId).order("revision", { ascending: false }).limit(20),
    ]);
    setIdea(row); setAuthorName(profileResult.data?.display_name || "همراه ایرانِ فردا");
    setEvidence((evidenceResult.data || []) as Evidence[]);
    setComments((commentResult.data || []) as Comment[]);
    setVersions((versionResult.data || []) as Version[]);
    setTitle(row.title); setSummary(row.summary); setProblem(row.problem); setProposal(row.proposal);
    setCategory(row.category); setProvince(row.province || ""); setCity(row.city || "");
    setVisibility(row.visibility);
    setError(""); setLoading(false);
  }, [ideaId]);
  useEffect(() => { void load(); }, [load]);

  const saveEdit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!supabase || !idea || !user) return;
    setBusy(true); setError(""); setNotice("");
    const result = await supabase.from("future_ideas").update({
      title: title.trim(), summary: summary.trim(), problem: problem.trim(), proposal: proposal.trim(),
      category, province: province || null, city: city.trim() || null, visibility,
    }).eq("id", idea.id);
    setBusy(false);
    if (result.error) { setError("ویرایش ذخیره نشد. ممکن است ایده وارد مرحلهٔ انتشار شده باشد."); return; }
    setNotice("ویرایش ذخیره شد و نسخهٔ قبلی در تاریخچه نگهداری شد.");
    setEditing(false); await load();
  };
  const submitForReview = async () => {
    if (!supabase || !idea) return;
    setBusy(true); setError(""); setNotice("");
    const result = await supabase.from("future_ideas").update({ status: "submitted" }).eq("id", idea.id);
    setBusy(false);
    if (result.error) setError("ارسال برای بازبینی انجام نشد."); else { setNotice("ایده برای بازبینی ارسال شد؛ هنوز عمومی نیست."); await load(); }
  };
  const addEvidence = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!supabase || !user || !idea) return;
    if (!/^https?:\/\//i.test(sourceUrl.trim())) { setError("پیوند منبع باید با http:// یا https:// آغاز شود."); return; }
    setBusy(true); setError(""); setNotice("");
    const result = await supabase.from("future_evidence").insert({ idea_id: idea.id, created_by: user.id, title: sourceTitle.trim(), url: sourceUrl.trim(), note: sourceNote.trim() });
    setBusy(false);
    if (result.error) setError("ثبت منبع انجام نشد."); else { setSourceTitle(""); setSourceUrl(""); setSourceNote(""); setNotice("منبع به ایده افزوده شد."); await load(); }
  };
  const addComment = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!supabase || !user || !idea) return;
    setBusy(true); setError(""); setNotice("");
    const result = await supabase.from("future_comments").insert({ idea_id: idea.id, author_id: user.id, content: comment.trim() });
    setBusy(false);
    if (result.error) setError("ثبت دیدگاه انجام نشد. فقط دربارهٔ ایده‌های عمومی و منتشرشده می‌توان نظر داد.");
    else { setComment(""); setNotice("دیدگاه ثبت شد."); await load(); }
  };

  if (loading) return <Shell active="/iran-farda/ideas"><div className={styles.loading}>در حال بارگذاری ایده…</div></Shell>;
  if (!idea) return <Shell active="/iran-farda/ideas"><p className={styles.alert} role="alert">{error || "ایده در دسترس نیست."}</p><Link href="/iran-farda/ideas" className={styles.buttonQuiet}>بازگشت به ایده‌ها</Link></Shell>;
  const isOwner = user?.id === idea.author_id;
  const canEdit = isOwner && ["draft", "submitted", "rejected"].includes(idea.status);
  const isPublic = idea.visibility === "public" && idea.status === "published";

  return <Shell active="/iran-farda/ideas">
    <section className={styles.section}>
      <div className={styles.ideaMeta}><span>{categoryLabel(idea.category)}</span>{idea.province && <span><MapPin size={12}/>{idea.province}{idea.city ? "، " + idea.city : ""}</span>}<span>{IDEA_STATUS_LABELS[idea.status] || idea.status}</span><span>نسخهٔ {idea.version.toLocaleString("fa-IR")}</span></div>
      <h1 className={styles.detailTitle}>{idea.title}</h1>
      <p className={styles.detailBody}>{idea.summary}</p>
      <p className={styles.ideaMeta}>ثبت‌کننده: {authorName} · {dateLabel(idea.created_at)} · {idea.visibility === "private" ? "خصوصی" : "درخواست انتشار عمومی"}</p>
      {idea.review_note && <p className={styles.notice}>یادداشت بازبین: {idea.review_note}</p>}
      {notice && <p className={styles.notice} role="status">{notice}</p>}
      {error && <p className={styles.alert} role="alert">{error}</p>}
      {canEdit && <div className={styles.heroActions}><button type="button" className={styles.buttonQuiet} onClick={() => setEditing((value) => !value)}><FileText size={14}/>{editing ? "بستن ویرایش" : "ویرایش ایده"}</button>{idea.status !== "submitted" && <button type="button" className={styles.buttonPrimary} disabled={busy} onClick={() => void submitForReview()}><Send size={14}/>ارسال برای بازبینی</button>}</div>}
      {editing && <form className={styles.panel} onSubmit={(event) => void saveEdit(event)}><h2>ویرایش ایده</h2><div className={styles.formGrid}>
        <div className={styles.field + " " + styles.fieldFull}><label>عنوان</label><input required minLength={4} maxLength={180} value={title} onChange={(e)=>setTitle(e.target.value)}/></div>
        <div className={styles.field + " " + styles.fieldFull}><label>خلاصه</label><textarea required minLength={20} maxLength={600} value={summary} onChange={(e)=>setSummary(e.target.value)}/></div>
        <div className={styles.field + " " + styles.fieldFull}><label>مسئله</label><textarea required minLength={10} maxLength={5000} value={problem} onChange={(e)=>setProblem(e.target.value)}/></div>
        <div className={styles.field + " " + styles.fieldFull}><label>پیشنهاد</label><textarea required minLength={10} maxLength={8000} value={proposal} onChange={(e)=>setProposal(e.target.value)}/></div>
        <div className={styles.field}><label>موضوع</label><select value={category} onChange={(e)=>setCategory(e.target.value)}>{IDEA_CATEGORIES.map(x=><option key={x.value} value={x.value}>{x.label}</option>)}</select></div>
        <div className={styles.field}><label>استان</label><select value={province} onChange={(e)=>setProvince(e.target.value)}><option value="">بدون استان</option>{IRAN_PROVINCES.map(x=><option key={x} value={x}>{x}</option>)}</select></div>
        <div className={styles.field}><label>شهر</label><input maxLength={80} value={city} onChange={(e)=>setCity(e.target.value)}/></div>
        <div className={styles.field}><label>حریم</label><select value={visibility} onChange={(e)=>setVisibility(e.target.value as "private"|"public")}><option value="private">خصوصی</option><option value="public">درخواست انتشار عمومی</option></select></div>
      </div><div className={styles.heroActions}><button className={styles.buttonPrimary} disabled={busy}>ذخیرهٔ نسخهٔ جدید</button></div></form>}
      <div className={styles.grid2}>
        <article className={styles.panel}><h2 className={styles.detailLabel}>مسئله</h2><p className={styles.detailBody}>{idea.problem}</p></article>
        <article className={styles.panel}><h2 className={styles.detailLabel}>پیشنهاد اولیه</h2><p className={styles.detailBody}>{idea.proposal}</p></article>
      </div>
      <section className={styles.panel} style={{marginTop:14}}><h2 className={styles.detailLabel}>منابع و شواهد</h2>
        {evidence.length ? evidence.map((item)=><article className={styles.sourceRow} key={item.id}><h4>{item.title}</h4>{item.note && <p>{item.note}</p>}<a href={item.url} target="_blank" rel="noopener noreferrer">{item.url} <ExternalLink size={12}/></a></article>) : <p className={styles.ideaMeta}>هنوز منبعی ثبت نشده است؛ ادعاهای بدون منبع باید به‌عنوان فرض یا تجربهٔ شخصی در نظر گرفته شوند.</p>}
        {isOwner && <form onSubmit={(event)=>void addEvidence(event)} className={styles.formGrid} style={{marginTop:12}}>
          <div className={styles.field}><label>عنوان منبع</label><input required minLength={3} maxLength={200} value={sourceTitle} onChange={(e)=>setSourceTitle(e.target.value)}/></div>
          <div className={styles.field}><label>پیوند منبع</label><input required type="url" maxLength={1000} value={sourceUrl} onChange={(e)=>setSourceUrl(e.target.value)} placeholder="https://…"/></div>
          <div className={styles.field + " " + styles.fieldFull}><label>یادداشت دربارهٔ منبع (اختیاری)</label><textarea rows={2} maxLength={1000} value={sourceNote} onChange={(e)=>setSourceNote(e.target.value)}/></div>
          <div className={styles.fieldFull}><button className={styles.buttonQuiet} disabled={busy}><Plus size={14}/>افزودن منبع</button></div>
        </form>}
      </section>
      <section className={styles.panel} style={{marginTop:14}}><h2 className={styles.detailLabel}><History size={15}/> تاریخچهٔ نسخه‌ها</h2>
        {versions.length ? versions.map((item)=><div className={styles.versionRow} key={item.id}><span>نسخهٔ قبلی {item.revision.toLocaleString("fa-IR")}</span><span>{dateLabel(item.created_at)}</span></div>) : <p className={styles.ideaMeta}>با نخستین ویرایش محتوایی، نسخهٔ قبلی اینجا ثبت می‌شود.</p>}
      </section>
      <section className={styles.panel} style={{marginTop:14}}><h2 className={styles.detailLabel}><MessageCircle size={15}/> گفت‌وگو دربارهٔ ایده</h2>
        {isPublic ? <>{comments.length ? comments.map((item)=><article className={styles.commentRow} key={item.id}><strong>همراه مشارکت‌کننده</strong><p>{item.content}</p><small className={styles.ideaMeta}>{dateLabel(item.created_at)}</small></article>) : <p className={styles.ideaMeta}>هنوز دیدگاهی ثبت نشده است.</p>}
          {user ? <form onSubmit={(event)=>void addComment(event)} className={styles.field} style={{marginTop:10}}><label>دیدگاه محترمانه و مرتبط</label><textarea required minLength={2} maxLength={2000} value={comment} onChange={(e)=>setComment(e.target.value)} placeholder="استدلال، پرسش یا پیشنهاد تکمیلی خود را بنویس…"/><button className={styles.buttonPrimary} disabled={busy}><Send size={14}/>ثبت دیدگاه</button></form> : <MemberSignInGate title="برای ثبت دیدگاه وارد حساب شو"/>}
        </> : <p className={styles.ideaMeta}>دیدگاه عمومی پس از انتشار ایده فعال می‌شود. حریم خصوصی صاحب ایده رعایت می‌شود.</p>}
      </section>
    </section>
  </Shell>;
}

export function IranFardaProfile() {
  const { user, loading: authLoading } = useSession();
  const [ideas, setIdeas] = useState<Idea[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!user || !supabase) { setLoading(false); return; }
    let active = true;
    void supabase.from("future_ideas").select("id,author_id,title,summary,problem,proposal,category,province,city,visibility,status,version,created_at,published_at,review_note").eq("author_id", user.id).order("updated_at", { ascending: false }).limit(100).then((result) => {
      if (!active) return;
      if (result.error) setError("ایده‌های حساب بارگذاری نشدند.");
      setIdeas((result.data || []) as Idea[]);
      setLoading(false);
    });
    return () => { active = false; };
  }, [user?.id]);
  if (authLoading) return <Shell active="/iran-farda/profile"><div className={styles.loading}>در حال بررسی حساب…</div></Shell>;
  if (!user) return <Shell active="/iran-farda/profile"><MemberSignInGate title="برای دیدن ایده‌های خودت وارد حساب شو"/></Shell>;
  return <Shell active="/iran-farda/profile"><section className={styles.section}>
    <div className={styles.sectionHead}><div><h2>ایده‌های من</h2><p>پیش‌نویس‌ها، موارد در انتظار بازبینی و ایده‌های منتشرشده فقط برای صاحب حساب نمایش داده می‌شوند.</p></div><Link className={styles.buttonPrimary} href="/iran-farda/ideas/new"><Plus size={15}/> ایدهٔ تازه</Link></div>
    {error && <p className={styles.alert} role="alert">{error}</p>}
    {loading ? <div className={styles.loading}>در حال دریافت ایده‌ها…</div> : ideas.length ? <div className={styles.ideaList}>{ideas.map((idea)=><article className={styles.ideaCard} key={idea.id}><div className={styles.ideaMeta}><span>{IDEA_STATUS_LABELS[idea.status] || idea.status}</span><span>{idea.visibility === "public" ? "درخواست انتشار عمومی" : "خصوصی"}</span><span>نسخهٔ {idea.version}</span></div><h3><Link href={"/iran-farda/ideas/" + idea.id}>{idea.title}</Link></h3><p>{idea.summary}</p>{idea.review_note && <p>{idea.review_note}</p>}</article>)}</div> : <div className={styles.empty}><Lightbulb size={22}/><strong>هنوز ایده‌ای ثبت نکرده‌ای</strong><p>یک مسئله یا فرصت را ثبت کن و بعد از آن منابع و دیدگاه‌ها را به آن اضافه کن.</p><Link className={styles.buttonPrimary} href="/iran-farda/ideas/new">شروع با یک ایده</Link></div>}
  </section></Shell>;
}

export function IranFardaAdmin() {
  const { user, role, loading: authLoading } = useSession();
  const [ideas, setIdeas] = useState<Idea[]>([]);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const load = useCallback(async () => {
    if (!supabase || !user || role !== "admin") { setLoading(false); return; }
    setLoading(true);
    const result = await supabase.from("future_ideas").select("id,author_id,title,summary,problem,proposal,category,province,city,visibility,status,version,created_at,published_at,review_note").eq("status", "submitted").order("created_at", { ascending: true }).limit(100);
    if (result.error) { setError("دریافت صف بازبینی انجام نشد. دسترسی مدیر در پایگاه داده بررسی شود."); setIdeas([]); }
    else { setIdeas((result.data || []) as Idea[]); setError(""); }
    setLoading(false);
  }, [user?.id, role]);
  useEffect(() => { void load(); }, [load]);
  const decide = async (idea: Idea, status: "published" | "rejected") => {
    if (!supabase || role !== "admin") return;
    setBusyId(idea.id); setError(""); setNotice("");
    const result = await supabase.from("future_ideas").update({ status, review_note: (notes[idea.id] || "").trim() || null }).eq("id", idea.id);
    setBusyId("");
    if (result.error) setError("ثبت نتیجهٔ بازبینی انجام نشد. مجوز واقعی در پایگاه داده بررسی می‌شود.");
    else { setNotice(status === "published" ? "ایده منتشر شد؛ فقط در صورت انتخاب انتشار عمومی در معرض دید عموم قرار می‌گیرد." : "ایده برای بازنگری برگشت داده شد."); await load(); }
  };
  if (authLoading) return <Shell active="/iran-farda/admin"><div className={styles.loading}>در حال بررسی مجوز…</div></Shell>;
  if (!user || role !== "admin") return <Shell active="/iran-farda/admin"><section className={styles.panel}><h2>صف بازبینی</h2><p>این بخش فقط برای مدیران مجاز است.</p><MemberSignInGate title="برای دسترسی به این بخش با حساب مدیر وارد شو"/></section></Shell>;
  return <Shell active="/iran-farda/admin"><section className={styles.section}>
    <div className={styles.sectionHead}><div><h2>صف بازبینی ایده‌ها</h2><p>انتشار تنها پس از بررسی محتوایی انجام می‌شود. نتیجهٔ بازبینی از رأی یا پسند کاربران مستقل است.</p></div><button className={styles.buttonQuiet} type="button" onClick={() => void load()}><RefreshCw size={14}/>تازه‌سازی</button></div>
    {error && <p className={styles.alert} role="alert">{error}</p>}{notice && <p className={styles.notice} role="status">{notice}</p>}
    {loading ? <div className={styles.loading}>در حال دریافت صف…</div> : ideas.length ? <div className={styles.ideaList}>{ideas.map((idea)=><article className={styles.adminRow} key={idea.id}>
      <div className={styles.ideaMeta}><span>{categoryLabel(idea.category)}</span><span>{idea.province || "ملی"}</span><span>{dateLabel(idea.created_at)}</span><span>{idea.visibility === "public" ? "درخواست انتشار عمومی" : "خصوصی"}</span></div>
      <h3><Link href={"/iran-farda/ideas/" + idea.id}>{idea.title}</Link></h3><p>{idea.summary}</p><p className={styles.ideaMeta}>مسئله: {idea.problem}</p>
      <label className={styles.field}>یادداشت بازبینی<textarea rows={2} maxLength={2000} value={notes[idea.id] || ""} onChange={(e)=>setNotes((current)=>({...current,[idea.id]:e.target.value}))} placeholder="نکته‌ای برای صاحب ایده یا دلیل رد…"/></label>
      <div className={styles.adminActions}><button className={styles.buttonPrimary} type="button" disabled={busyId === idea.id || idea.visibility !== "public"} onClick={()=>void decide(idea,"published")}><CheckCircle2 size={14}/>تأیید و انتشار</button><button className={styles.buttonQuiet} type="button" disabled={busyId === idea.id} onClick={()=>void decide(idea,"rejected")}>بازگرداندن برای بازنگری</button>{idea.visibility === "private" && <span className={styles.ideaMeta}>خصوصی؛ حتی پس از تأیید نیز عمومی نمی‌شود.</span>}</div>
    </article>)}</div> : <div className={styles.empty}><ShieldCheck size={23}/><strong>صف بازبینی خالی است</strong><p>وقتی ایده‌ای برای بررسی ارسال شود اینجا نمایش داده می‌شود. هیچ دادهٔ نمونه‌ای اضافه نشده است.</p></div>}
  </section></Shell>;
}
