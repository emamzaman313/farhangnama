"use client";

import Link from "next/link";
import {
  Activity, AlertCircle, ArrowDownToLine, ArrowUpLeft, BadgeCheck, BellRing, Check,
  ChevronDown, CircleDot, Clock3, Code2, FileText, Filter, Heart, LoaderCircle,
  LockKeyhole, MessageCircle, RefreshCw, Search, Send, ShieldCheck, UserPlus,
  UserRoundCog, Vote, X, XCircle
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useSession } from "@/components/Providers";
import { supabase } from "@/lib/supabase";

type ActivityRow = {
  id: number;
  actor_id: string | null;
  action: string;
  resource_type: string;
  resource_id: string | null;
  reason: string | null;
  before_data: Record<string, unknown> | null;
  after_data: Record<string, unknown> | null;
  metadata: Record<string, unknown> | null;
  created_at: string;
};
type Person = { id: string; display_name: string; avatar_url?: string | null };
type PollRow = { id: string; title: string; purpose: string; status: string; created_by: string; show_results: boolean; created_at: string; department_id?: string | null };
type CommentRow = { id: string; post_id: string; content: string; visible: boolean; created_at: string; profiles?: { display_name: string } | null; posts?: { title: string } | null };
type QuestionRow = {
  id: string; title: string; body: string; category_id: string | null; visibility: string;
  share_consent: boolean; status: string; created_at: string; is_published: boolean;
  published_question: string | null; published_answer_short: string | null;
  published_answer: string | null; sources: unknown[];
};
type Responder = { user_id: string; display_name: string; role_names: string };
type OverviewStats = { posts: number; comments: number; supports: number; musicLabel: string };
type Props = { embedded?: boolean; overviewStats?: OverviewStats };

const numberFa = new Intl.NumberFormat("fa-IR");
const questionStatuses: Record<string, string> = {
  received: "دریافت‌شده", triage: "بررسی اولیه", categorized: "موضوع‌بندی‌شده",
  assigned: "ارجاع‌شده", researching: "در حال بررسی منابع", awaiting_specialist: "در انتظار متخصص",
  reviewing: "بازبینی", answer_ready: "پاسخ آمادهٔ بازبینی", answered: "پاسخ‌داده‌شده",
  awaiting_user: "در انتظار پیام کاربر", needs_clarification: "نیازمند توضیح",
  reopened: "دوباره بازشده", resolved: "رسیدگی‌شده", closed: "بسته‌شده"
};

const actionNames: Record<string, string> = {
  "member.joined": "عضو تازه به فرهنگ‌نما پیوست",
  "role.assignment.created": "یک سمت تازه واگذار شد",
  "role.assignment.status_changed": "وضعیت یک انتصاب تغییر کرد",
  "story.created": "روایت تازه ثبت شد",
  "story.visibility_changed": "وضعیت انتشار روایت تغییر کرد",
  "story.updated": "روایت ویرایش شد",
  "story.deleted": "روایت حذف شد",
  "comment.created": "نظر تازه ثبت شد",
  "comment.moderated": "وضعیت نمایش نظر تغییر کرد",
  "comment.edited": "نظر ویرایش شد",
  "comment.deleted": "نظر حذف شد",
  "reaction.added": "تعامل تازه ثبت شد",
  "reaction.removed": "تعامل برداشته شد",
  "reaction.changed": "نوع تعامل تغییر کرد",
  "poll.created": "نظرسنجی تازه ساخته شد",
  "poll.status_changed": "وضعیت نظرسنجی تغییر کرد",
  "poll.updated": "نظرسنجی ویرایش شد",
  "poll.response_submitted": "رأی تازه در نظرسنجی ثبت شد",
  "question.received": "شبهه یا پرسش تازه دریافت شد",
  "question.response_added": "پاسخ یا یادداشت برای یک پرونده ثبت شد",
  "question.message_added": "پیام تازه در پروندهٔ پرسش ثبت شد",
  "question.status_changed": "وضعیت پروندهٔ پرسش تغییر کرد",
  "question.updated": "پروندهٔ پرسش ویرایش شد",
  "question.assigned": "پرونده به پاسخ‌گو ارجاع شد",
  "content.created": "محتوای تازه ثبت شد",
  "content.status_changed": "مرحلهٔ بازبینی محتوا تغییر کرد",
  "content.updated": "محتوا ویرایش شد",
  "content.reviewed": "نتیجهٔ بازبینی محتوا ثبت شد",
  "member.admin_action_created": "اقدام مدیریتی برای یک عضو ثبت شد",
  "ticket.created": "درخواست پشتیبانی تازه ثبت شد",
  "ticket.status_changed": "وضعیت تیکت تغییر کرد",
  "ticket.updated": "تیکت پشتیبانی به‌روزرسانی شد",
  "support.requested": "درخواست حمایت تازه ثبت شد",
  "support.message_added": "پیام تازه در پشتیبانی ثبت شد",
  "chat.message_added": "پیام تازه در گفت‌وگوی زنده ثبت شد",
  "chat.session_created": "گفت‌وگوی زندهٔ تازه آغاز شد",
  "chat.session_assigned": "گفت‌وگوی زنده به مسئول ارجاع شد",
  "chat.session_status_changed": "وضعیت گفت‌وگوی زنده تغییر کرد",
  "support.status_changed": "وضعیت حمایت تغییر کرد",
  "support.updated": "درخواست حمایت ویرایش شد",
  "project.member_requested": "درخواست عضویت در پروژه ثبت شد",
  "project.member_status_changed": "وضعیت عضویت پروژه تغییر کرد",
  "project.task_created": "وظیفهٔ تازه‌ای در پروژه ساخته شد",
  "project.task_status_changed": "وضعیت وظیفهٔ پروژه تغییر کرد",
  "project.task_updated": "وظیفهٔ پروژه ویرایش شد"
};

function metaText(value: unknown, fallback = "") {
  return typeof value === "string" || typeof value === "number" ? String(value) : fallback;
}
function eventDescription(event: ActivityRow, people: Record<string, string> = {}, roleNames: Record<string, string> = {}) {
  const meta = event.metadata || {};
  const name = metaText(meta.display_name);
  const title = metaText(meta.title || meta.subject);
  const status = metaText(meta.status || meta.payment_status);
  const excerpt = metaText(meta.excerpt);
  if (event.action === "member.joined") return (name || "یک عضو تازه") + " ثبت‌نام کرد.";
  if (event.action.startsWith("role.assignment")) {
    const after = event.after_data || {};
    const roleCode = metaText(meta.role_code || after.role_code);
    const roleName = metaText(meta.role_name || roleNames[roleCode] || roleCode, "سمت");
    const personId = metaText(meta.member_id || meta.user_id || after.user_id);
    const person = metaText(meta.member_name || people[personId] || (personId ? "عضو " + personId.slice(0,6) : "عضو"));
    return person + " به سمت «" + roleName + "» منصوب شد.";
  }
  if (event.action.startsWith("comment.")) return excerpt ? "«" + excerpt + "»" : "یک نظر ثبت یا بازبینی شد.";
  if (event.action.startsWith("reaction.")) return metaText(meta.reaction_type, "تعامل") + " برای یک روایت ثبت شد.";
  if (event.action === "poll.response_submitted") return "یک پاسخ " + (meta.anonymous === true ? "ناشناس " : "") + "برای «" + title + "» ثبت شد.";
  if (event.action.startsWith("poll.")) return title ? "«" + title + "» · " + (status || "در جریان") : "یک نظرسنجی تغییر وضعیت داد.";
  if (event.action === "question.response_added") return "برای پروندهٔ این پرسش پاسخ یا یادداشت ثبت شد.";
  if (event.action === "question.message_added") return "پیام تازه‌ای به پروندهٔ پرسش افزوده شد.";
  if (event.action === "question.assigned") {
    const assignee = metaText(meta.assignee_id);
    return "پرونده به " + (people[assignee] || (assignee ? "عضو " + assignee.slice(0,6) : "پاسخ‌گوی مجاز")) + " ارجاع شد.";
  }
  if (event.action.startsWith("question.")) return title ? "«" + title + "» · " + (questionStatuses[status] || status || "در انتظار رسیدگی") : "یک پروندهٔ پرسش تغییر کرد.";
  if (event.action.startsWith("story.")) return title ? "«" + title + "»" : "یک روایت فرهنگی تغییر کرد.";
  if (event.action === "content.reviewed") return "«" + title + "» · " + metaText(meta.stage, "مرحلهٔ بازبینی") + " · " + metaText(meta.decision, "ثبت تصمیم");
  if (event.action.startsWith("content.")) return title ? "«" + title + "» · " + status : "یک محتوای ارسالی تغییر کرد.";
  if (event.action === "member.admin_action_created") { const targetId = metaText(meta.target_user_id); return (people[targetId] || (targetId ? "عضو " + targetId.slice(0,6) : "عضو")) + " · " + metaText(meta.action_type, "اقدام مدیریتی") + (title ? " · " + title : ""); }
  if (event.action.startsWith("ticket.")) return title ? "«" + title + "» · " + status : "یک درخواست پشتیبانی تغییر کرد.";
  if (event.action === "support.message_added") return "پیام تازه‌ای در پروندهٔ پشتیبانی ثبت شد.";
  if (event.action.startsWith("support.")) return status ? "وضعیت درخواست حمایت: " + status : "درخواست حمایت ثبت شد.";
  if (event.action === "chat.message_added") return "پیام تازه در نشست گفت‌وگوی زنده ثبت شد.";
  if (event.action === "chat.session_created") return "موضوع: " + metaText(meta.topic, "گفت‌وگوی تازه");
  if (event.action === "chat.session_assigned") {
    const assignedId = metaText(meta.assigned_to || event.after_data?.assigned_to);
    return "گفت‌وگو به " + (people[assignedId] || (assignedId ? "عضو " + assignedId.slice(0,6) : "مسئول مجاز")) + " واگذار شد.";
  }
  if (event.action.startsWith("chat.")) return "وضعیت نشست گفت‌وگو: " + status;
  if (event.action.startsWith("project.")) return title || "یک فعالیت پروژه به‌روزرسانی شد.";
  return event.reason || event.resource_type || "رویداد سامانه";
}
function eventTone(action: string) {
  if (action.includes("rejected") || action.includes("deleted")) return "danger";
  if (action.includes("created") || action.includes("received") || action.includes("requested") || action.includes("joined")) return "mint";
  if (action.includes("status") || action.includes("assigned") || action.includes("moderated")) return "amber";
  return "blue";
}
function eventIcon(action: string) {
  if (action.startsWith("member")) return UserPlus;
  if (action.startsWith("role")) return ShieldCheck;
  if (action.startsWith("poll")) return Vote;
  if (action.startsWith("question") || action.startsWith("chat")) return MessageCircle;
  if (action.startsWith("comment")) return MessageCircle;
  if (action.startsWith("reaction")) return Heart;
  if (action.startsWith("support")) return ShieldCheck;
  if (action.startsWith("story") || action.startsWith("content")) return FileText;
  return Activity;
}

export function AdminActivityCenter({ embedded = false, overviewStats }: Props) {
  const { user, role, loading: sessionLoading } = useSession();
  const [permissions, setPermissions] = useState<string[]>([]);
  const [permissionReady, setPermissionReady] = useState(false);
  const [databaseAuditAccess, setDatabaseAuditAccess] = useState(false);
  const [isSiteOwner, setIsSiteOwner] = useState(false);
  const [logs, setLogs] = useState<ActivityRow[]>([]);
  const [people, setPeople] = useState<Record<string, string>>({});
  const [roleNames, setRoleNames] = useState<Record<string, string>>({});
  const [polls, setPolls] = useState<PollRow[]>([]);
  const [comments, setComments] = useState<CommentRow[]>([]);
  const [questions, setQuestions] = useState<QuestionRow[]>([]);
  const [loadingData, setLoadingData] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [autoFollow, setAutoFollow] = useState(true);
  const autoFollowRef = useRef(true);
  const [unseen, setUnseen] = useState(0);
  const [hasOlder, setHasOlder] = useState(true);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [view, setView] = useState<"stream" | "queue">("stream");
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [selectedEvent, setSelectedEvent] = useState<ActivityRow | null>(null);
  const [busyId, setBusyId] = useState("");
  const [selectedQuestion, setSelectedQuestion] = useState<QuestionRow | null>(null);
  const [responders, setResponders] = useState<Responder[]>([]);
  const [assigneeId, setAssigneeId] = useState("");
  const [answer, setAnswer] = useState("");
  const [answerShort, setAnswerShort] = useState("");
  const [sources, setSources] = useState("");
  const [questionStatus, setQuestionStatus] = useState("researching");
  const [publishAnswer, setPublishAnswer] = useState(false);
  const [publicQuestion, setPublicQuestion] = useState("");
  const [questionBusy, setQuestionBusy] = useState(false);
  const [questionError, setQuestionError] = useState("");
  const [questionNotice, setQuestionNotice] = useState("");
  const streamRef = useRef<HTMLDivElement>(null);

  const isAdmin = role === "admin";
  const canAudit = isAdmin || databaseAuditAccess || permissions.some((item) => item.startsWith("audit_log.view [global]"));
  const canQuestionWork = isAdmin || ["question.assign", "question.view_assigned", "question.answer_draft"].some((code) => permissions.some((item) => item.startsWith(code + " [")));
  const canApprovePolls = isSiteOwner || permissions.some((item) => item.startsWith("poll.approve ["));
  const canAssign = isAdmin || permissions.some((item) => item.startsWith("question.assign ["));
  const canPublishAnswer = isAdmin || permissions.some((item) => item.startsWith("question.publish [global]"));

  useEffect(() => { autoFollowRef.current = autoFollow; }, [autoFollow]);

  useEffect(() => {
    let alive = true;
    setPermissionReady(false);
    if (!user || !supabase) {
      setPermissions([]);
      setPermissionReady(true);
      return () => { alive = false; };
    }
    void Promise.all([
      supabase.rpc("get_my_role_appointments"),
      supabase.rpc("can_view_activity_center"),
      supabase.rpc("is_site_superadmin")
    ]).then(([appointments, accessResult, ownerResult]) => {
      if (!alive) return;
      if (appointments.error) setPermissions([]);
      else {
        const rows = (appointments.data || []) as { permission_list?: string | null }[];
        setPermissions(rows.flatMap((row) => (row.permission_list || "").split(", ").filter(Boolean)));
      }
      setDatabaseAuditAccess(accessResult.data === true);
      setIsSiteOwner(!ownerResult.error && ownerResult.data === true);
      setPermissionReady(true);
    });
    return () => { alive = false; };
  }, [user]);

  const loadData = useCallback(async (quiet = false) => {
    if (!supabase || !canAudit) { if (!supabase) setLoadingData(false); return; }
    if (quiet) setRefreshing(true); else setLoadingData(true);
    setError("");
    const [logResult, pollResult, commentResult] = await Promise.all([
      supabase.from("audit_logs")
        .select("id,actor_id,action,resource_type,resource_id,reason,before_data,after_data,metadata,created_at")
        .order("created_at", { ascending: false }).limit(120),
      supabase.from("polls")
        .select("id,title,purpose,status,created_by,show_results,created_at,department_id")
        .eq("status", "pending_review").order("created_at", { ascending: false }).limit(40),
      supabase.from("comments")
        .select("id,post_id,content,visible,created_at,profiles(display_name),posts(title)")
        .eq("visible", false).order("created_at", { ascending: false }).limit(40)
    ]);

    if (logResult.error) setError("گزارش فعالیت‌ها بارگذاری نشد؛ دسترسی audit_log.view یا اتصال را بررسی کن.");
    else {
      const rows = ((logResult.data || []) as ActivityRow[]).slice().reverse();
      setLogs(rows);
      setHasOlder(rows.length >= 120);
    }
    setPolls((pollResult.error ? [] : (pollResult.data || [])) as PollRow[]);
    setComments((commentResult.error ? [] : (commentResult.data || [])) as unknown as CommentRow[]);

    if (canQuestionWork) {
      const { data, error: questionLoadError } = await supabase.from("community_questions")
        .select("id,title,body,category_id,visibility,share_consent,status,created_at,is_published,published_question,published_answer_short,published_answer,sources")
        .not("status", "in", '("answered","resolved","closed","spam")')
        .order("created_at", { ascending: false }).limit(50);
      if (!questionLoadError) setQuestions((data || []) as QuestionRow[]);
      else setQuestions([]);
    } else setQuestions([]);

    const activityRows = (logResult.data || []) as ActivityRow[];
    const actorIds = Array.from(new Set([
      ...activityRows.map((row) => row.actor_id),
      ...activityRows.map((row) => {
        const meta = row.metadata || {};
        const after = row.after_data || {};
        return meta.user_id || meta.member_id || meta.assignee_id || meta.assigned_to || meta.target_user_id || after.user_id || after.assigned_to;
      })
    ].filter((id): id is string => typeof id === "string" && !!id)));
    if (actorIds.length) {
      const { data: profiles } = await supabase.from("profiles").select("id,display_name").in("id", actorIds);
      const next: Record<string, string> = {};
      (profiles || []).forEach((profile: Person) => { next[profile.id] = profile.display_name || "عضو"; });
      setPeople(next);
    }
    setLoadingData(false);
    setRefreshing(false);
  }, [canAudit, canQuestionWork]);

  useEffect(() => {
    if (permissionReady && canAudit) void loadData();
    else if (permissionReady) setLoadingData(false);
  }, [permissionReady, canAudit, loadData]);

  useEffect(() => {
    if (!supabase || !canAudit) return;
    const channel = supabase.channel("farhangnama-admin-audit-live")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "audit_logs" }, (payload) => {
        const row = payload.new as ActivityRow;
        setLogs((current) => {
          if (current.some((item) => item.id === row.id)) return current;
          if (!autoFollowRef.current) setUnseen((count) => count + 1);
          return [...current, row].slice(-250);
        });
        if (row.actor_id && supabase) {
          void supabase.from("profiles").select("id,display_name").eq("id", row.actor_id).maybeSingle()
            .then(({ data }) => { if (data) setPeople((current) => ({ ...current, [data.id]: data.display_name || "عضو" })); });
        }
        if (row.metadata?.requires_action === true) {
          void loadData(true);
        }
      })
      .subscribe();
    return () => { void supabase?.removeChannel(channel); };
  }, [canAudit, loadData]);

  useEffect(() => {
    if (autoFollow && streamRef.current) {
      streamRef.current.scrollTop = streamRef.current.scrollHeight;
      setUnseen(0);
    }
  }, [logs, autoFollow, view]);

  const filteredLogs = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase("fa-IR");
    return logs.filter((event) => {
      const matchesType = filter === "all" || (filter === "pending" ? event.metadata?.requires_action === true : event.action.startsWith(filter));
      const haystack = [event.action, event.resource_type, event.reason || "", eventDescription(event, people, roleNames), people[event.actor_id || ""] || ""].join(" ").toLocaleLowerCase("fa-IR");
      return matchesType && (!needle || haystack.includes(needle));
    });
  }, [filter, logs, people, query, roleNames]);

  const pendingTotal = polls.length + comments.length + questions.filter((item) => !["answered","resolved","closed","spam"].includes(item.status)).length;

  const loadOlder = async () => {
    if (!supabase || !logs.length || loadingOlder || !hasOlder) return;
    setLoadingOlder(true);
    const oldest = logs[0].created_at;
    const { data, error: oldError } = await supabase.from("audit_logs")
      .select("id,actor_id,action,resource_type,resource_id,reason,before_data,after_data,metadata,created_at")
      .lt("created_at", oldest).order("created_at", { ascending: false }).limit(100);
    if (oldError) setError("بارگذاری رویدادهای قدیمی‌تر ناموفق بود.");
    else {
      const older = ((data || []) as ActivityRow[]).slice().reverse();
      setLogs((current) => [...older, ...current]);
      setHasOlder(older.length === 100);
    }
    setLoadingOlder(false);
  };

  const updatePoll = async (poll: PollRow, status: "active" | "rejected") => {
    if (!supabase || !user) return;
    setBusyId(poll.id); setError(""); setNotice("");
    const values = status === "active"
      ? { status, approved_by: user.id, approved_at: new Date().toISOString() }
      : { status };
    const { error: updateError } = await supabase.from("polls").update(values).eq("id", poll.id);
    if (updateError) {
      const message = updateError.message || "";
      const ownPoll = /authors cannot|creator|own poll/i.test(message);
      const missingPermission = /permission|policy|row-level security|42501/i.test(message);
      setError(ownPoll
        ? "این نظرسنجی را خودت ساخته‌ای؛ برای رعایت بازبینی مستقل، شخص دیگری با مجوز «مدیر نظرسنجی» باید آن را تأیید یا رد کند."
        : missingPermission
          ? "حساب فعلی مجوز «poll.approve» ندارد. مدیر کل باید از بخش سازمان و انتصاب‌ها، سمت «مدیر نظرسنجی» را با دامنهٔ بخش جامعه به این حساب واگذار کند."
          : "عملیات انجام نشد: " + message);
    }
    else {
      setNotice(status === "active" ? "نظرسنجی تأیید و منتشر شد." : "نظرسنجی رد شد؛ سازنده می‌تواند نتیجهٔ بازبینی را پیگیری کند.");
      await loadData(true);
    }
    setBusyId("");
  };

  const moderateComment = async (comment: CommentRow, visible: boolean) => {
    if (!supabase) return;
    setBusyId(comment.id); setError(""); setNotice("");
    const { error: updateError } = await supabase.from("comments").update({ visible }).eq("id", comment.id);
    if (updateError) setError("این نظر تغییر نکرد؛ برای این اقدام به مجوز مدیریت یا بازبینی نظر نیاز است.");
    else { setNotice(visible ? "نظر منتشر شد." : "نظر پنهان شد."); await loadData(true); }
    setBusyId("");
  };

  const openQuestion = async (question: QuestionRow) => {
    setSelectedQuestion(question);
    setQuestionStatus(question.status);
    setPublicQuestion(question.published_question || question.title);
    setAnswer(""); setAnswerShort(""); setSources("");
    setPublishAnswer(false); setQuestionError(""); setQuestionNotice("");
    setResponders([]); setAssigneeId("");
    if (canAssign && supabase) {
      const { data, error: responderError } = await supabase.rpc("get_question_responders", { p_question_id: question.id });
      if (responderError) setQuestionError("فهرست پاسخ‌گوهای مجاز بارگذاری نشد.");
      else {
        const eligible = (data || []) as Responder[];
        setResponders(eligible);
        setAssigneeId(eligible[0]?.user_id || "");
      }
    }
  };

  const submitQuestion = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!supabase || !user || !selectedQuestion) return;
    const body = answer.trim();
    const short = answerShort.trim() || body.replace(/\s+/g, " ").slice(0, 180);
    const refs = sources.split("\n").map((source) => source.trim()).filter(Boolean).map((citation) => ({ citation }));
    if (body && refs.length === 0) { setQuestionError("برای پاسخ کامل، دست‌کم یک منبع ثبت کن."); return; }
    if (!body && answerShort.trim()) { setQuestionError("برای پاسخ کوتاه، متن کامل پاسخ را هم بنویس."); return; }
    if (publishAnswer && (!selectedQuestion.share_consent || selectedQuestion.visibility !== "public_request")) { setQuestionError("این پرسش اجازهٔ انتشار عمومی ندارد."); return; }
    if (publishAnswer && (!publicQuestion.trim() || short.length < 10 || body.length < 20 || refs.length === 0)) { setQuestionError("برای انتشار، متن پرسش، پاسخ کوتاه و کامل و منبع لازم است."); return; }
    setQuestionBusy(true); setQuestionError(""); setQuestionNotice("");
    const { error: saveError } = await supabase.rpc("submit_question_response", {
      p_question_id: selectedQuestion.id, p_status: questionStatus, p_body: body,
      p_answer_short: short, p_sources: refs, p_publish: publishAnswer,
      p_public_question: publishAnswer ? publicQuestion.trim() : null
    });
    if (saveError) setQuestionError("ذخیرهٔ پاسخ انجام نشد؛ مجوز پاسخ‌گویی و وضعیت ارجاع را بررسی کن.");
    else {
      setQuestionNotice(body ? "پاسخ و منابع ذخیره شد و اعلان پرونده ثبت شد." : "وضعیت پرونده به‌روزرسانی شد.");
      setSelectedQuestion({ ...selectedQuestion, status: questionStatus });
      setAnswer(""); setAnswerShort(""); setSources("");
      await loadData(true);
    }
    setQuestionBusy(false);
  };

  const assignQuestion = async () => {
    if (!supabase || !selectedQuestion || !assigneeId) return;
    setQuestionBusy(true); setQuestionError(""); setQuestionNotice("");
    const { error: assignmentError } = await supabase.rpc("assign_question_responder", {
      p_question_id: selectedQuestion.id, p_assignee_id: assigneeId, p_assignment_kind: "primary"
    });
    if (assignmentError) setQuestionError("ارجاع انجام نشد؛ سمت فعال و مجوز ارجاع پاسخ‌گو را بررسی کن.");
    else {
      setQuestionNotice("پرونده به پاسخ‌گوی انتخاب‌شده ارجاع شد.");
      setSelectedQuestion({ ...selectedQuestion, status: "assigned" });
      setQuestionStatus("assigned");
      await loadData(true);
    }
    setQuestionBusy(false);
  };

  const actorLabel = (event: ActivityRow) => event.actor_id ? people[event.actor_id] || ("عضو " + event.actor_id.slice(0, 6)) : "سامانه";
  const goToLatest = () => {
    setAutoFollow(true); autoFollowRef.current = true;
    if (streamRef.current) streamRef.current.scrollTo({ top: streamRef.current.scrollHeight, behavior: "smooth" });
    setUnseen(0);
  };

  if (sessionLoading || !permissionReady) {
    return <section className={"activity-center " + (embedded ? "embedded" : "")}><div className="activity-center-loading"><LoaderCircle className="spin" /> در حال بررسی مجوز پنل...</div></section>;
  }
  if (!user || !canAudit) {
    return <section className={"activity-center activity-no-access " + (embedded ? "embedded" : "")}>
      <div className="activity-no-access-icon"><LockKeyhole size={21} /></div>
      <div><strong>مرکز نظارت زنده</strong><p>نمایش گزارش کامل به مجوز سراسری audit_log.view نیاز دارد. مدیر سامانه یا حساب دارای مجوز ممیزی می‌تواند وارد شود.</p></div>
    </section>;
  }

  return <section className={"activity-center " + (embedded ? "embedded" : "activity-center-page")} dir="rtl">
    <div className="activity-center-head">
      <div className="activity-center-title">
        <div className="activity-terminal-mark"><Code2 size={19} /><span /></div>
        <div><span className="activity-kicker">CULTURENAMA / LIVE OPERATIONS</span><h2>مرکز نظارت و عملیات</h2><p>جریان زندهٔ رویدادها، بررسی‌ها و اقدام‌های مهم سایت</p></div>
      </div>
      <div className="activity-head-actions">
        <span className="activity-live-status"><i /> LIVE</span>
        <button type="button" className="activity-icon-button" onClick={() => void loadData(true)} disabled={refreshing} title="تازه‌سازی"><RefreshCw size={16} className={refreshing ? "spin" : ""} /></button>
        {!embedded && <><Link href="/admin" className="activity-back-link">بازگشت به اتاق مدیریت <ArrowUpLeft size={15} /></Link><Link href="/" className="activity-back-link">بازگشت به سایت <ArrowUpLeft size={15} /></Link></>}
      </div>
    </div>

    <div className="activity-metrics">
      <div><span>EVENT STREAM</span><strong>{numberFa.format(logs.length)}</strong><small>رویداد بارگذاری‌شده</small></div>
      <div className="attention"><span>NEEDS REVIEW</span><strong>{numberFa.format(pendingTotal)}</strong><small>مورد نیازمند پیگیری</small></div>
      {overviewStats ? <>
        <div><span>STORIES</span><strong>{numberFa.format(overviewStats.posts)}</strong><small>روایت ثبت‌شده</small></div>
        <div><span>COMMENTS</span><strong>{numberFa.format(overviewStats.comments)}</strong><small>نظرهای جامعه</small></div>
        <div><span>SUPPORT</span><strong>{numberFa.format(overviewStats.supports)}</strong><small>درخواست حمایت</small></div>
        <div><span>SITE AUDIO</span><strong>{overviewStats.musicLabel}</strong><small>پخش همگانی</small></div>
      </> : <div><span>QUESTION DESK</span><strong>{numberFa.format(questions.length)}</strong><small>پروندهٔ باز پرسش‌ها</small></div>}
    </div>

    {(error || notice) && <div className={"activity-feedback " + (error ? "error" : "success")} role={error ? "alert" : "status"}>{error || notice}<button type="button" onClick={() => { setError(""); setNotice(""); }} aria-label="بستن"><X size={14} /></button></div>}

    <div className="activity-toolbar">
      <div className="activity-view-tabs">
        <button type="button" className={view === "stream" ? "active" : ""} onClick={() => setView("stream")}><Activity size={15} /> جریان رویدادها</button>
        <button type="button" className={view === "queue" ? "active" : ""} onClick={() => setView("queue")}><BellRing size={15} /> صف پیگیری <b>{numberFa.format(pendingTotal)}</b></button>
      </div>
      <label className="activity-search"><Search size={15} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="جست‌وجو در رویدادها..." /><kbd>/</kbd></label>
    </div>

    {view === "stream" ? <>
      <div className="activity-stream-filters">
        <span><Filter size={14} /> فیلتر:</span>
        {([["all","همه"],["pending","نیازمند اقدام"],["poll.","نظرسنجی و رأی"],["question.","شبهه و پرسش"],["comment.","نظرها"],["reaction.","پسندها"],["content.","بازبینی محتوا"],["member.admin_action","اقدام مدیریتی"],["chat.","گفت‌وگو"],["support.","پشتیبانی"],["member.","عضویت"],["role.","انتصاب"]] as [string,string][]).map(([key,label]) =>
          <button type="button" key={key} className={filter === key ? "active" : ""} onClick={() => setFilter(key)}>{label}</button>
        )}
        <button type="button" className={"activity-follow-toggle " + (autoFollow ? "enabled" : "")} onClick={() => setAutoFollow((value) => !value)}>
          <span /> اتواسکرول {autoFollow ? "روشن" : "خاموش"}
        </button>
      </div>
      <div className="activity-terminal">
        <div className="activity-terminal-bar">
          <div className="activity-terminal-dots"><i /><i /><i /></div>
          <span>activity.stream.log</span>
          <small>{numberFa.format(filteredLogs.length)} ROWS · UTF-8</small>
        </div>
        {hasOlder && <button className="activity-load-older" type="button" onClick={() => void loadOlder()} disabled={loadingOlder}>{loadingOlder ? <LoaderCircle className="spin" size={14} /> : <ArrowDownToLine size={14} />} بارگذاری رویدادهای قدیمی‌تر</button>}
        <div className="activity-stream-window" ref={streamRef} onScroll={() => { if (!autoFollowRef.current && streamRef.current && streamRef.current.scrollHeight - streamRef.current.scrollTop - streamRef.current.clientHeight < 28) setUnseen(0); }}>
          {loadingData ? <div className="activity-stream-empty"><LoaderCircle className="spin" /> در حال دریافت رویدادها...</div> : filteredLogs.length ? filteredLogs.map((event) => {
            const Icon = eventIcon(event.action);
            const tone = eventTone(event.action);
            const requiresAction = event.metadata?.requires_action === true;
            return <article className={"activity-event tone-" + tone} key={event.id}>
              <div className="activity-event-rail"><span><Icon size={15} /></span></div>
              <div className="activity-event-body">
                <div className="activity-event-topline"><span className="activity-event-code">{event.action}</span><time>{new Date(event.created_at).toLocaleString("fa-IR")}</time></div>
                <strong>{actionNames[event.action] || event.action}</strong>
                <p>{eventDescription(event, people, roleNames)}</p>
                <div className="activity-event-meta"><span><CircleDot size={11} /> {actorLabel(event)}</span><span>{event.resource_type}{event.resource_id ? " / " + event.resource_id.slice(0,8) : ""}</span>{requiresAction && <em>نیازمند اقدام</em>}</div>
                <div className="activity-event-actions"><button type="button" onClick={() => setSelectedEvent(event)}>جزئیات رویداد <ChevronDown size={13} /></button>
                  {event.resource_type === "community_question" && canQuestionWork && <button type="button" onClick={() => { const match = questions.find((item) => item.id === event.resource_id); if (match) void openQuestion(match); else window.location.href = "/admin/dialogue"; }}>پیگیری پرونده <ArrowUpLeft size={13} /></button>}
                  {event.resource_type === "poll" && <Link href="/admin/polls">مدیریت نظرسنجی <ArrowUpLeft size={13} /></Link>}
                  {(event.resource_type === "chat_session" || event.resource_type === "support_ticket") && <Link href={event.resource_type === "chat_session" ? "/admin/chat" : "/admin/operations"}>باز کردن میز رسیدگی <ArrowUpLeft size={13} /></Link>}
                  {(event.resource_type === "content_submission" || event.resource_type === "support_request") && <Link href="/admin/operations">بررسی در اتاق عملیات <ArrowUpLeft size={13} /></Link>}
                  {event.resource_type === "user_role_assignment" && <Link href="/admin/organization">مشاهدهٔ انتصاب‌ها <ArrowUpLeft size={13} /></Link>}
                  {event.resource_type === "member" && <Link href="/admin/users">فهرست اعضا <ArrowUpLeft size={13} /></Link>}
                  {(event.resource_type === "project_member" || event.resource_type === "project_task") && <Link href="/admin/projects">مدیریت پروژه‌ها <ArrowUpLeft size={13} /></Link>}
                </div>
              </div>
            </article>;
          }) : <div className="activity-stream-empty"><Activity size={22} /><strong>رویدادی برای این فیلتر پیدا نشد</strong><span>با ثبت فعالیت تازه، این جریان به‌روزرسانی می‌شود.</span></div>}
        </div>
        {!autoFollow && unseen > 0 && <button type="button" className="activity-unseen-button" onClick={goToLatest}>{numberFa.format(unseen)} رویداد تازه · رفتن به آخر <ArrowDownToLine size={15} /></button>}
        <div className="activity-terminal-footer"><span><i /> STREAM CONNECTED</span><span>AUDIT / READ ONLY</span><span>{autoFollow ? "FOLLOW: ON" : "FOLLOW: PAUSED"}</span></div>
      </div>
    </> : <div className="activity-queue-grid">
      <section className="activity-queue-section">
        <header><div><span className="activity-queue-icon violet"><Vote size={16} /></span><div><h3>نظرسنجی‌های منتظر تأیید</h3><small>پیش از عمومی‌شدن بازبینی کن</small></div></div><b>{numberFa.format(polls.length)}</b></header>
        {polls.length ? polls.map((poll) => <article key={poll.id} className="activity-queue-card">
          <strong>{poll.title}</strong><p>{poll.purpose || "توضیحی ثبت نشده است."}</p><small>{new Date(poll.created_at).toLocaleString("fa-IR")}</small>
          <div>{canApprovePolls ? <><button type="button" disabled={busyId === poll.id} onClick={() => void updatePoll(poll,"active")}><Check size={14} /> تأیید و انتشار</button><button type="button" className="reject" disabled={busyId === poll.id} onClick={() => void updatePoll(poll,"rejected")}><XCircle size={14} /> رد نظرسنجی</button></> : <p className="activity-permission-note">برای تأیید یا رد، انتصاب فعال «مدیر نظرسنجی» با دامنهٔ بخش جامعه لازم است. <Link href="/admin/organization">مدیریت انتصاب‌ها</Link></p>}</div>
        </article>) : <div className="activity-queue-empty">نظرسنجی منتظر تأییدی وجود ندارد.</div>}
      </section>
      <section className="activity-queue-section">
        <header><div><span className="activity-queue-icon mint"><MessageCircle size={16} /></span><div><h3>نظرهای در انتظار بررسی</h3><small>انتشار یا پنهان‌سازی با مجوز ناظر</small></div></div><b>{numberFa.format(comments.length)}</b></header>
        {comments.length ? comments.map((comment) => <article key={comment.id} className="activity-queue-card">
          <strong>{comment.profiles?.display_name || "همراه فرهنگ"}</strong><p>{comment.content}</p><small>در روایت «{comment.posts?.title || "روایت"}» · {new Date(comment.created_at).toLocaleString("fa-IR")}</small>
          <div><button type="button" disabled={busyId === comment.id} onClick={() => void moderateComment(comment,true)}><Check size={14} /> انتشار نظر</button><button type="button" className="reject" disabled={busyId === comment.id} onClick={() => void moderateComment(comment,false)}><XCircle size={14} /> نگه‌داشتن در انتظار</button></div>
        </article>) : <div className="activity-queue-empty">نظری در صف بررسی نیست یا مجوز مشاهدهٔ آن را نداری.</div>}
      </section>
      <section className="activity-queue-section questions">
        <header><div><span className="activity-queue-icon amber"><MessageCircle size={16} /></span><div><h3>پرونده‌های پرسش و شبهه</h3><small>پاسخ مستند یا واگذاری به متخصص</small></div></div><b>{numberFa.format(questions.length)}</b></header>
        {questions.length ? questions.map((question) => <article key={question.id} className="activity-queue-card">
          <strong>{question.title}</strong><p>{question.body.slice(0,220)}{question.body.length>220?"…":""}</p>
          <small>{questionStatuses[question.status] || question.status} · {new Date(question.created_at).toLocaleString("fa-IR")} · {question.visibility === "private" ? "خصوصی" : "درخواست انتشار عمومی"}</small>
          <div><button type="button" onClick={() => void openQuestion(question)}><FileText size={14} /> پیگیری شبهه و پاسخ</button></div>
        </article>) : <div className="activity-queue-empty">پرونده‌ای برای حساب شما در دسترس نیست یا همه بسته شده‌اند.</div>}
        {!canQuestionWork && <p className="activity-permission-note">برای دیدن و پاسخ‌دادن به متن شبهه، باید سمت پاسخ‌گویی یا ارجاع داشته باشی.</p>}
      </section>
    </div>}

    {selectedEvent && <div className="activity-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelectedEvent(null); }}>
      <section className="activity-modal" role="dialog" aria-modal="true" aria-labelledby="activity-event-title">
        <header><div><span className="activity-kicker">EVENT INSPECTOR / #{selectedEvent.id}</span><h3 id="activity-event-title">{actionNames[selectedEvent.action] || selectedEvent.action}</h3></div><button type="button" onClick={() => setSelectedEvent(null)} aria-label="بستن"><X size={18}/></button></header>
        <div className="activity-modal-summary"><b>{eventDescription(selectedEvent)}</b><span>{actorLabel(selectedEvent)} · {new Date(selectedEvent.created_at).toLocaleString("fa-IR")}</span></div>
        <div className="activity-detail-grid"><div><small>نوع رویداد</small><code>{selectedEvent.action}</code></div><div><small>منبع</small><code>{selectedEvent.resource_type}</code></div><div><small>شناسه</small><code>{selectedEvent.resource_id || "—"}</code></div><div><small>شناسهٔ عامل</small><code>{selectedEvent.actor_id || "system"}</code></div></div>
        <label className="activity-json-label">METADATA / <span>جزئیات ثبت‌شده</span></label>
        <pre className="activity-json">{JSON.stringify(selectedEvent.metadata || {},null,2)}</pre>
        {(selectedEvent.before_data || selectedEvent.after_data) && <><label className="activity-json-label">STATE SNAPSHOT / <span>تغییر وضعیت</span></label><pre className="activity-json">{JSON.stringify({before:selectedEvent.before_data,after:selectedEvent.after_data},null,2)}</pre></>}
        {selectedEvent.resource_type === "community_question" && canQuestionWork && <Link className="activity-modal-link" href="/admin/dialogue">باز کردن میز کامل پرسش‌وپاسخ <ArrowUpLeft size={15}/></Link>}
      </section>
    </div>}

    {selectedQuestion && <div className="activity-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !questionBusy) setSelectedQuestion(null); }}>
      <section className="activity-modal activity-question-modal" role="dialog" aria-modal="true" aria-labelledby="activity-question-title">
        <header><div><span className="activity-kicker">CASE FILE / {selectedQuestion.id.slice(0,8)}</span><h3 id="activity-question-title">پیگیری شبهه و پاسخ</h3></div><button type="button" onClick={() => !questionBusy && setSelectedQuestion(null)} aria-label="بستن"><X size={18}/></button></header>
        <div className="activity-question-body"><span className="activity-question-status">{questionStatuses[selectedQuestion.status] || selectedQuestion.status}</span><h4>{selectedQuestion.title}</h4><p>{selectedQuestion.body}</p><small>{selectedQuestion.visibility === "private" ? <><LockKeyhole size={13}/> این پرونده خصوصی است و نباید بدون رضایت منتشر شود.</> : "ارسال‌کننده درخواست بررسی برای انتشار عمومی داده است."}</small></div>
        {questionError && <p className="activity-modal-error" role="alert">{questionError}</p>}
        {questionNotice && <p className="activity-modal-success" role="status">{questionNotice}</p>}
        {canAssign && <div className="activity-assignment-box"><label><UserRoundCog size={15}/> واگذاری به پاسخ‌گوی مجاز<select value={assigneeId} onChange={(event) => setAssigneeId(event.target.value)} disabled={!responders.length}><option value="">{responders.length ? "انتخاب پاسخ‌گو" : "پاسخ‌گوی فعالی پیدا نشد"}</option>{responders.map((person) => <option key={person.user_id} value={person.user_id}>{person.display_name} · {person.role_names}</option>)}</select></label><button type="button" disabled={questionBusy || !assigneeId} onClick={() => void assignQuestion()}><UserRoundCog size={14}/> ارجاع پرونده</button></div>}
        <form className="activity-answer-form" onSubmit={(event) => void submitQuestion(event)}>
          <label>وضعیت پرونده<select value={questionStatus} onChange={(event) => setQuestionStatus(event.target.value)}>{Object.entries(questionStatuses).map(([key,value]) => <option key={key} value={key}>{value}</option>)}</select></label>
          <label>پاسخ کوتاه<textarea rows={2} maxLength={1200} value={answerShort} onChange={(event) => setAnswerShort(event.target.value)} placeholder="خلاصهٔ پاسخ برای اعلان صاحب پرسش..."/></label>
          <label>پاسخ کامل و مستند<textarea rows={5} maxLength={8000} value={answer} onChange={(event) => setAnswer(event.target.value)} placeholder="پاسخ دقیق و قابل فهم را بنویس..."/></label>
          <label>منابع پاسخ (هر منبع در یک خط)<textarea rows={3} value={sources} onChange={(event) => setSources(event.target.value)} placeholder="عنوان کتاب، شماره صفحه یا پیوند منبع معتبر..."/></label>
          {canPublishAnswer && <label className="activity-publish-check"><input type="checkbox" checked={publishAnswer} onChange={(event) => setPublishAnswer(event.target.checked)}/> انتشار عمومی همین پاسخ منبع‌دار</label>}
          {publishAnswer && <label>متن پاک‌سازی‌شدهٔ پرسش<input value={publicQuestion} onChange={(event) => setPublicQuestion(event.target.value)}/></label>}
          <button className="activity-submit-answer" type="submit" disabled={questionBusy}><Send size={15}/>{questionBusy ? "در حال ثبت..." : "ثبت پاسخ و تغییر وضعیت"}</button>
        </form>
      </section>
    </div>}
  </section>;
}
