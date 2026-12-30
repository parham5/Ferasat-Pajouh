"use client";
import { streakCopy, rankCopy } from "@/content/copy";

import dynamic from "next/dynamic";
import { Component, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Locale } from "@/content/levels";
import { apiPost, useApi } from "@/lib/client/api";
import { resolveGraphics } from "@/lib/graphics";
import { formatDate, formatNumber } from "@/lib/format";
import { href, portalHref } from "@/components/site/paths";
import { Flash, Icon, Notice, Spinner, useFlash } from "@/components/ui/kit";
import { AvatarPortrait } from "./AvatarPortrait";
import {
  deriveLook,
  rarityLabel,
  seasonColor,
  type AchievementRow,
  type AvatarLook,
  type CertificateRow,
  type EquipSlot,
  type GameItem,
  type Gamification,
  type MissionRow,
  type Roadmap,
  type VirtualZone,
} from "./look";
import type { SceneLevel } from "./AcademyScene";

// Three.js only downloads when the court or the studio is actually shown on this page.
const SceneHost = dynamic(() => import("./AcademyScene").then((m) => m.SceneHost), { ssr: false });
const AvatarStage = dynamic(() => import("./AvatarStage"), { ssr: false });

class SceneBoundary extends Component<{ onError: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onError();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

const LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"] as const;

const ZONE_NAMES: Record<VirtualZone, [string, string]> = {
  hall: ["میدان آکادمی", "Academy court"],
  path: ["مسیر شش‌سطحی", "Six-level path"],
  reading: ["حوزهٔ خواندن", "Reading area"],
  writing: ["حوزهٔ نوشتن", "Writing area"],
  speaking: ["حوزهٔ گفتار", "Speaking area"],
  listening: ["حوزهٔ شنیدار", "Listening area"],
  achievements: ["تالار دستاوردها", "Achievement hall"],
  certificates: ["گالری گواهی‌ها", "Certificate gallery"],
  avatar: ["استودیوی آواتار", "Avatar studio"],
  shop: ["فروشگاه جایزه", "Reward shop"],
  missions: ["مرکز مأموریت‌ها", "Mission hub"],
  seasons: ["فصل‌ها و محیط‌ها", "Seasons and environments"],
};

const TABS: { key: string; zones: VirtualZone[]; icon: string; label: [string, string] }[] = [
  { key: "hall", zones: ["hall"], icon: "building", label: ["میدان آکادمی", "Academy court"] },
  { key: "path", zones: ["path"], icon: "roadmap", label: ["مسیر شش‌سطحی", "Six-level path"] },
  { key: "skills", zones: ["reading", "writing", "speaking", "listening"], icon: "spark", label: ["حوزه‌های مهارت", "Skill areas"] },
  { key: "achievements", zones: ["achievements"], icon: "star", label: ["تالار دستاوردها", "Achievement hall"] },
  { key: "certificates", zones: ["certificates"], icon: "certificate", label: ["گالری گواهی‌ها", "Certificate gallery"] },
  { key: "avatar", zones: ["avatar"], icon: "avatar", label: ["استودیوی آواتار", "Avatar studio"] },
  { key: "shop", zones: ["shop"], icon: "coin", label: ["فروشگاه جایزه", "Reward shop"] },
  { key: "missions", zones: ["missions"], icon: "flag", label: ["مرکز مأموریت‌ها", "Mission hub"] },
  { key: "seasons", zones: ["seasons"], icon: "sun", label: ["فصل‌ها", "Seasons"] },
];

const SKILL_CARDS: { key: "reading" | "writing" | "speaking" | "listening"; zone: VirtualZone; icon: string; label: [string, string]; body: [string, string] }[] = [
  {
    key: "reading",
    zone: "reading",
    icon: "book",
    label: ["خواندن", "Reading"],
    body: ["درک متن، واژگان در بافت و سرعت خواندن را با تمرین‌های کوتاه و بازخوانی داستان‌ها تقویت کنید.", "Build comprehension, vocabulary in context and reading speed with short texts and re-reading."],
  },
  {
    key: "writing",
    zone: "writing",
    icon: "edit",
    label: ["نوشتن", "Writing"],
    body: ["از جمله‌سازی تا نوشتن متن‌های بلندتر؛ تمرین‌ها را در بخش تکالیف میز کار تحویل دهید تا مدرس بازخورد بدهد.", "From sentence building to longer texts; submit tasks in your portal assignments for teacher feedback."],
  },
  {
    key: "speaking",
    zone: "speaking",
    icon: "mic",
    label: ["گفتار", "Speaking"],
    body: ["روان‌گویی، تلفظ و گفت‌وگو دربارهٔ موقعیت‌های واقعی؛ در کلاس‌ها و تمرین‌های صوتی تکرار کنید.", "Fluency, pronunciation and real-life conversation; practise in class and with recorded tasks."],
  },
  {
    key: "listening",
    zone: "listening",
    icon: "play",
    label: ["شنیدار", "Listening"],
    body: ["گوش دادن فعال با فایل‌های صوتی و ویدیویی منابع کلاس؛ جزئیات و ایدهٔ کلی را هم‌زمان بگیرید.", "Active listening with your class audio and video resources; catch both detail and gist."],
  },
];

const AVATAR_SLOTS: { slot: EquipSlot; label: [string, string]; optional: boolean }[] = [
  { slot: "HAIR", label: ["مو", "Hair"], optional: false },
  { slot: "OUTFIT", label: ["پوشش", "Outfit"], optional: false },
  { slot: "HAT", label: ["کلاه", "Hat"], optional: true },
  { slot: "ACCESSORY", label: ["لوازم", "Accessory"], optional: true },
  { slot: "FRAME", label: ["قاب", "Frame"], optional: true },
  { slot: "BACKGROUND", label: ["پس‌زمینه", "Background"], optional: true },
  { slot: "TITLE", label: ["عنوان نمایشی", "Display title"], optional: true },
];

const PERIOD_NAMES: Record<MissionRow["period"], [string, string]> = {
  DAILY: ["روزانه", "Daily"],
  WEEKLY: ["هفتگی", "Weekly"],
  SEASONAL: ["فصلی", "Seasonal"],
  ONBOARDING: ["آغازین", "Onboarding"],
};

const SLOT_NAMES: Record<string, [string, string]> = {
  HAIR: ["مو", "Hair"],
  OUTFIT: ["پوشش", "Outfit"],
  ACCESSORY: ["لوازم", "Accessory"],
  HAT: ["کلاه", "Hat"],
  BACKGROUND: ["پس‌زمینه", "Background"],
  FRAME: ["قاب", "Frame"],
  THEME: ["پوسته", "Theme"],
  TITLE: ["عنوان", "Title"],
  CHEST: ["صندوق", "Chest"],
};

function Bar({ percent, label }: { percent: number; label: string }) {
  const value = Math.max(0, Math.min(100, Math.round(percent)));
  return (
    <div className="h-2 w-full overflow-hidden rounded-full" style={{ background: "var(--panel-2)" }} role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={value}>
      <div className="h-full rounded-full bg-orange transition-[width]" style={{ width: `${value}%` }} />
    </div>
  );
}

function rarityClass(rarity: string): string {
  if (rarity === "LEGENDARY") return "badge-orange";
  if (rarity === "EPIC") return "badge-warn";
  if (rarity === "RARE") return "badge-info";
  return "badge";
}

type Reward = { title: string; detail: string };

export function VirtualAcademy({ locale }: { locale: Locale }) {
  const isFa = locale === "fa";
  const t = useCallback((fa: string, en: string) => (isFa ? fa : en), [isFa]);

  const [zone, setZone] = useState<VirtualZone>("hall");
  const [night, setNight] = useState(false);
  const [nightTouched, setNightTouched] = useState(false);
  const [env, setEnv] = useState({ ready: false, webgl: false, lowPower: false, reduced: false });
  const [sceneFailed, setSceneFailed] = useState(false);
  const [sceneKey, setSceneKey] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);
  const [reward, setReward] = useState<Reward | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const flash = useFlash();

  const account = useApi<{ user: { role: string } | null }>("auth/me");
  const gam = useApi<Gamification>(account.data?.user?.role === "STUDENT" ? "student/gamification" : null);
  const isStudent = Boolean(gam.data);
  const roadmap = useApi<Roadmap>(isStudent ? "student/roadmap" : null, [isStudent]);
  const certs = useApi<{ certificates: CertificateRow[] }>(isStudent ? "student/certificates" : null, [isStudent]);

  /* ---------- Environment detection ---------- */
  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => {
      const { quality, supported } = resolveGraphics("auto");
      setEnv({ ready: true, webgl: supported, lowPower: quality === "light", reduced: query.matches });
    };
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (nightTouched) return;
    const hour = new Date().getHours();
    setNight(hour >= 19 || hour < 6);
  }, [nightTouched]);

  useEffect(() => {
    if (!reward) return;
    const timer = window.setTimeout(() => setReward(null), 8000);
    return () => window.clearTimeout(timer);
  }, [reward]);

  const authState: "loading" | "student" | "guest" | "other" | "error" =
    gam.data ? "student" : gam.loading && !gam.error ? "loading" : gam.error?.status === 401 ? "guest" : gam.error?.status === 403 ? "other" : gam.error ? "error" : "loading";

  const data = gam.data ?? null;
  const look: AvatarLook = useMemo(() => deriveLook(data?.profile.equipped ?? {}, data?.inventory ?? []), [data]);
  const sceneLevels: SceneLevel[] = useMemo(() => {
    if (roadmap.data?.skillTree?.length) return roadmap.data.skillTree.map((n) => ({ level: n.level, status: n.status }));
    return LEVELS.map((level) => ({ level, status: "LOCKED" as const }));
  }, [roadmap.data]);
  const seasonTheme = data?.activeSeason?.theme ?? null;

  const goZone = useCallback(
    (next: VirtualZone) => {
      setZone(next);
      window.requestAnimationFrame(() => {
        const el = panelRef.current;
        if (!el) return;
        const rect = el.getBoundingClientRect();
        if (rect.top > window.innerHeight - 160 || rect.top < 60) {
          el.scrollIntoView({ behavior: env.reduced ? "auto" : "smooth", block: "start" });
        }
      });
    },
    [env.reduced],
  );

  const activeTab = TABS.find((tab) => tab.zones.includes(zone))?.key ?? "hall";
  const showScene = env.ready && env.webgl && !sceneFailed;
  const on3d = showScene;

  async function act(key: string, fn: () => Promise<void>) {
    setBusy(key);
    flash.clear();
    try {
      await fn();
    } catch (error) {
      flash.setError(error);
    } finally {
      setBusy(null);
    }
  }

  /* ---------- Real gamification actions ---------- */
  function purchase(item: GameItem) {
    void act(`buy-${item.id}`, async () => {
      await apiPost("student/gamification/purchase", { itemId: item.id });
      const name = isFa ? item.nameFa : item.nameEn;
      flash.setOk(t(`«${name}» به مجموعهٔ شما اضافه شد.`, `“${name}” was added to your collection.`));
      setReward({ title: t("خرید موفق", "Purchase complete"), detail: t(`«${name}» اکنون در استودیوی آواتار و فروشگاه شماست.`, `“${name}” is now in your avatar studio and inventory.`) });
      gam.reload();
    });
  }

  function equip(slot: EquipSlot, item: GameItem | null) {
    void act(`equip-${slot}-${item?.id ?? "none"}`, async () => {
      await apiPost("student/gamification/equip", { itemId: item ? item.id : null, slot });
      flash.setOk(item ? t(`«${isFa ? item.nameFa : item.nameEn}» انتخاب شد.`, `“${isFa ? item.nameFa : item.nameEn}” is now equipped.`) : t("این مورد برداشته شد.", "That item was removed."));
      gam.reload();
    });
  }

  function openChest(item: GameItem) {
    void act(`chest-${item.id}`, async () => {
      const result = await apiPost<{ coins: number; item: GameItem | null }>("student/gamification/open-chest", { itemId: item.id });
      const parts: string[] = [];
      if (result.coins > 0) parts.push(t(`${formatNumber(result.coins, locale)} سکه`, `${formatNumber(result.coins, locale)} coins`));
      if (result.item) parts.push(t(`آیتم «${isFa ? result.item.nameFa : result.item.nameEn}»`, `item “${isFa ? result.item.nameFa : result.item.nameEn}”`));
      const detail = parts.length ? parts.join(isFa ? " و " : " and ") : t("صندوق باز شد.", "The chest opened.");
      setReward({ title: t("صندوق باز شد!", "Chest opened!"), detail });
      flash.setOk(t("صندوق باز شد.", "The chest was opened."));
      gam.reload();
    });
  }

  function claimMission(mission: MissionRow) {
    const progress = mission.progress;
    if (!progress) return;
    void act(`mission-${mission.id}`, async () => {
      await apiPost("student/gamification/claim-mission", { progressId: progress.id });
      setReward({
        title: t("پاداش مأموریت", "Mission reward"),
        detail: t(`+${formatNumber(mission.rewardXp, locale)} تجربه و +${formatNumber(mission.rewardCoins, locale)} سکه به حساب شما اضافه شد.`, `+${formatNumber(mission.rewardXp, locale)} XP and +${formatNumber(mission.rewardCoins, locale)} coins were added to your account.`),
      });
      flash.setOk(t("پاداش دریافت شد.", "Reward claimed."));
      gam.reload();
    });
  }

  const locPath = useCallback(
    (path: string) => {
      if (!isFa) return path.startsWith("/en") ? path : `/en${path.startsWith("/") ? path : `/${path}`}`;
      return path;
    },
    [isFa],
  );

  const equippedTitle = useMemo(() => {
    const slug = data?.profile.equipped?.TITLE;
    if (!slug) return null;
    const row = data?.inventory.find((r) => r.item.slug === slug && r.item.slot === "TITLE");
    return row ? (isFa ? row.item.nameFa : row.item.nameEn) : null;
  }, [data, isFa]);

  /* ---------- Auth call-to-action ---------- */
  const loginCta = (
    <div className="flex flex-wrap items-center gap-2">
      <a className="btn" href={href(locale, "/login")}>
        {t("ورود به میز کار", "Sign in to your portal")}
      </a>
      <a className="btn btn-outline" href={href(locale, "/register")}>
        {t("ثبت‌نام زبان‌آموز", "Student registration")}
      </a>
    </div>
  );

  const needsLogin = (whatFa: string, whatEn: string) => (
    <div className="card border-dashed p-6 text-center">
      <div className="arch mx-auto grid size-14 place-items-center rounded-full border border-orange/40 text-orange">
        <Icon name="lock" className="size-6" />
      </div>
      <p className="mx-auto mt-3 max-w-lg muted">{t(whatFa, whatEn)}</p>
      <div className="mt-4 flex justify-center">{authState === "other" ? <a className="btn" href={portalHref(locale, "STUDENT")}>{t("رفتن به میز کار", "Open portal")}</a> : loginCta}</div>
    </div>
  );

  const wrongRoleNote =
    authState === "other" ? (
      <Notice tone="info">
        {t("این بخش برای حساب زبان‌آموز طراحی شده است. با حساب مدرس یا مدیر می‌توانید از میز کار خود استفاده کنید.", "This space is designed for student accounts. Use your own portal with a teacher or admin account.")}
      </Notice>
    ) : null;

  /* ---------- Panels ---------- */

  function renderOverviewPanel() {
    const d = data;
    const unlocked = d ? d.achievements.filter((a) => a.unlockedAt).length : 0;
    const cefr = roadmap.data?.progress.cefrIndex ?? 0;
    return (
      <div className="space-y-5">
        {authState === "error" && gam.error && (
          <Notice tone="bad">
            <span className="flex flex-wrap items-center justify-between gap-2">
              {t("ارتباط با سرور برقرار نشد.", "Could not reach the server.")}
              <button type="button" className="btn btn-outline btn-sm" onClick={gam.reload}>
                {t("تلاش دوباره", "Try again")}
              </button>
            </span>
          </Notice>
        )}
        {authState === "loading" && <Spinner label={t("در حال بارگذاری…", "Loading…")} />}
        {d && (
          <>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="card p-4">
                <p className="text-xs muted">{t("تجربه (XP)", "Experience (XP)")}</p>
                <p className="display mt-1 text-2xl">{formatNumber(d.profile.xp, locale)}</p>
                <p className="mt-2 text-xs muted">
                  {t(`سطح ${formatNumber(d.profile.level, locale)} · ${formatNumber(d.profile.progress.percent, locale)}٪ تا سطح بعد`, `Level ${formatNumber(d.profile.level, locale)} · ${formatNumber(d.profile.progress.percent, locale)}% to next level`)}
                </p>
                <div className="mt-1.5">
                  <Bar percent={d.profile.progress.percent} label={t("پیشرفت سطح", "Level progress")} />
                </div>
              </div>
              <div className="card p-4">
                <p className="text-xs muted">{t("سکه‌های جایزه", "Reward coins")}</p>
                <p className="display mt-1 text-2xl">{formatNumber(d.profile.coins, locale)}</p>
                <p className="mt-2 text-xs muted">{t("فقط برای آیتم‌های مجازی؛ بدون ارزش مالی.", "For virtual items only; no monetary value.")}</p>
              </div>
              <div className="card p-4">
                <p className="text-xs muted">{t("مسیر CEFR", "CEFR path")}</p>
                <p className="display mt-1 text-2xl">
                  {cefr > 0 ? `${formatNumber(cefr, locale)} / ${formatNumber(roadmap.data?.progress.total ?? 6, locale)}` : "—"}
                </p>
                <p className="mt-2 text-xs muted">
                  {roadmap.data?.input.currentLevel
                    ? t(`سطح فعلی: ${roadmap.data.input.currentLevel}`, `Current level: ${roadmap.data.input.currentLevel}`)
                    : t("سطحی از مسیر ثبت نشده است.", "No level recorded on your path yet.")}
                </p>
              </div>
              <div className="card p-4">
                <p className="text-xs muted">{t("دستاوردها", "Achievements")}</p>
                <p className="display mt-1 text-2xl">
                  {formatNumber(unlocked, locale)} / {formatNumber(d.achievements.length, locale)}
                </p>
                <p className="mt-2 text-xs muted">{t("نشان‌های بازشده از مجموع نشان‌ها", "Unlocked badges out of all badges")}</p>
              </div>
            </div>
            <p className="text-sm muted">
              {t("این اعداد از دادهٔ واقعی حساب شما در میز کار خوانده می‌شوند: کلاس‌ها، کارنامه‌ها، آزمون‌ها و فعالیت‌های جایزه.", "These figures come from your real portal data: classes, report cards, exams and reward activity.")}
            </p>
          </>
        )}
        {authState === "guest" && (
          <div className="card-quiet arch p-6">
            <h2 className="text-xl font-bold">{t("آکادمی مجازی، ادامهٔ مسیر یادگیری شما", "The virtual academy continues your learning journey")}</h2>
            <p className="mt-2 max-w-2xl muted">
              {t(
                "محوطهٔ سه‌بعدی، مسیر شش‌سطحی، حوزه‌های مهارت، تالار دستاوردها، گالری گواهی‌ها، استودیوی آواتار، فروشگاه جایزه و مرکز مأموریت‌ها اینجا هستند. برای دیدن پیشرفت واقعی خود وارد حساب زبان‌آموزی شوید.",
                "The 3D court, six-level path, skill areas, achievement hall, certificate gallery, avatar studio, reward shop and mission hub live here. Sign in with a student account to see your real progress.",
              )}
            </p>
            <div className="mt-4">{loginCta}</div>
            <p className="mt-3 text-xs muted">
              {t("بدون ورود، فقط نقشهٔ آکادمی و راهنمای بخش‌ها نمایش داده می‌شود و هیچ پیشرفتی برای شما ساخته نمی‌شود.", "Without signing in you only see the academy map and section guides; no progress is invented for you.")}
            </p>
          </div>
        )}
        {authState === "other" && (
          <div className="space-y-3">
            {wrongRoleNote}
            <p className="text-sm muted">{t("برای دیدن آکادمی مجازی با حساب زبان‌آموز وارد شوید.", "Sign in with a student account to explore personal progress in the virtual academy.")}</p>
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {TABS.filter((tab) => tab.key !== "hall").map((tab) => {
            const target: VirtualZone = tab.zones[0];
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => goZone(target)}
                className="card flex items-start gap-3 p-4 text-start transition-colors hover:border-orange"
              >
                <span className="grid size-10 shrink-0 place-items-center rounded bg-orange/15 text-orange">
                  <Icon name={tab.icon} />
                </span>
                <span className="min-w-0">
                  <span className="block font-bold">{isFa ? tab.label[0] : tab.label[1]}</span>
                  <span className="mt-1 block text-xs muted">
                    {tab.key === "path" && t("شش سطح CEFR و پیشنهادهای گام بعد", "Six CEFR levels and next-step suggestions")}
                    {tab.key === "skills" && t("خواندن، نوشتن، گفتار و شنیدار", "Reading, writing, speaking and listening")}
                    {tab.key === "achievements" && t("نشان‌های واقعی بازشده با فعالیت درسی", "Real badges unlocked by your coursework")}
                    {tab.key === "certificates" && t("گواهی‌های پایان دورهٔ معتبر با کد استعلام", "Valid completion certificates with verification codes")}
                    {tab.key === "avatar" && t("چهرهٔ سه‌بعدی و آیتم‌های خریداری‌شده", "A 3D character and the items you own")}
                    {tab.key === "shop" && t("خرید آیتم با سکهٔ جایزه", "Spend reward coins on cosmetic items")}
                    {tab.key === "missions" && t("مأموریت‌های روزانه، هفتگی و فصلی", "Daily, weekly and seasonal missions")}
                    {tab.key === "seasons" && t("رویدادهای فصلی و نور روز و شب", "Seasonal events with day and night lighting")}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  function renderPathPanel() {
    if (authState === "loading") return <Spinner label={t("در حال بارگذاری…", "Loading…")} />;
    if (!data) {
      return (
        <div className="space-y-4">
          {wrongRoleNote}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {LEVELS.map((level) => (
              <div key={level} className="card p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="display text-2xl text-orange">{level}</span>
                  <Icon name="lock" className="size-5 opacity-60" />
                </div>
                <p className="mt-2 text-sm muted">
                  {t("سطح", "Level")} {level} {t("از مسیر شش‌سطحی CEFR؛ وضعیت شما پس از ورود نمایش داده می‌شود.", "of the six-level CEFR path; your status appears after signing in.")}
                </p>
              </div>
            ))}
          </div>
          {needsLogin("برای دیدن سطح فعلی، سطح‌های طی‌شده و پیشنهادهای شخصی مسیر، وارد حساب زبان‌آموزی شوید.", "Sign in with a student account to see your current level, completed levels and personal next steps.")}
        </div>
      );
    }
    if (roadmap.loading && !roadmap.data) return <Spinner label={t("در حال بارگذاری مسیر…", "Loading your path…")} />;
    if (roadmap.error && !roadmap.data) {
      return (
        <Notice tone="bad">
          <span className="flex flex-wrap items-center justify-between gap-2">
            {t("مسیر یادگیری بارگذاری نشد.", "Your learning path could not be loaded.")}
            <button type="button" className="btn btn-outline btn-sm" onClick={roadmap.reload}>
              {t("تلاش دوباره", "Try again")}
            </button>
          </span>
        </Notice>
      );
    }
    const rm = roadmap.data;
    if (!rm) return null;
    const statusLabel = (status: string) => (status === "COMPLETED" ? t("طی‌شده", "Completed") : status === "CURRENT" ? t("سطح فعلی", "Current level") : t("قفل / بعدی", "Locked / next"));
    const statusClass = (status: string) => (status === "COMPLETED" ? "badge-ok" : status === "CURRENT" ? "badge-orange" : "badge");
    const langLabel = rm.input.languageCode === "tr" ? t("ترکی استانبولی", "Istanbul Turkish") : t("انگلیسی", "English");
    return (
      <div className="space-y-5">
        <div className="card p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="eyebrow">{t("مسیر یادگیری شما", "Your learning path")}</p>
              <h2 className="text-xl font-bold">
                {langLabel}
                {rm.input.currentLevel ? ` · ${rm.input.currentLevel}` : ""}
              </h2>
            </div>
            <div className="flex flex-wrap gap-2 text-sm">
              <span className="badge badge-info">
                {t("پیشرفت CEFR", "CEFR progress")}: {formatNumber(rm.progress.cefrIndex, locale)}/{formatNumber(rm.progress.total, locale)}
              </span>
              <span className="badge">
                {t("میانگین مهارت‌ها", "Average skills")}: {rm.input.skills ? formatNumber(rm.progress.xpAverage, locale) : "—"}
              </span>
              <span className="badge">
                {t("میانگین آزمون‌ها", "Exam average")}: {rm.input.examAverage !== null ? `${formatNumber(rm.input.examAverage, locale)}٪` : "—"}
              </span>
            </div>
          </div>
          <div className="mt-4">
            <Bar percent={(rm.progress.cefrIndex / Math.max(1, rm.progress.total)) * 100} label={t("پیشرفت در مسیر شش‌سطحی", "Progress on the six-level path")} />
          </div>
        </div>

        <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {rm.skillTree.map((node, index) => (
            <li key={node.level} className="card relative p-4" style={node.status === "CURRENT" ? { borderColor: "var(--color-orange, #ff6b00)" } : undefined}>
              <div className="flex items-center justify-between gap-2">
                <span className="display text-2xl">{node.level}</span>
                <span className={`badge ${statusClass(node.status)}`}>{statusLabel(node.status)}</span>
              </div>
              <p className="mt-2 text-xs muted">{t(`گام ${formatNumber(index + 1, locale)} از ۶`, `Step ${formatNumber(index + 1, locale)} of 6`)}</p>
              <div className="mt-3 flex items-center gap-2">
                <Icon name={node.status === "COMPLETED" ? "check" : node.status === "CURRENT" ? "play" : "lock"} className="size-4" />
                <a className="link text-sm font-semibold" href={locPath(node.coursesHref)}>
                  {t("دوره‌های این سطح", "Courses at this level")}
                </a>
              </div>
            </li>
          ))}
        </ol>

        <section>
          <h2 className="mb-3 text-lg font-bold">{t("گام‌های پیشنهادی بر پایهٔ وضعیت واقعی شما", "Suggested next steps based on your real record")}</h2>
          {rm.recommendations.length === 0 ? (
            <div className="card border-dashed p-6 text-center text-sm muted">{t("در حال حاضر پیشنهاد تازه‌ای نیست. مسیر را ادامه دهید!", "No new suggestion right now. Keep going on your path!")}</div>
          ) : (
            <ul className="grid gap-3 md:grid-cols-2">
              {rm.recommendations.map((rec) => (
                <li key={rec.id} className="card flex flex-col p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`badge ${rec.priority === "HIGH" ? "badge-orange" : rec.priority === "MEDIUM" ? "badge-warn" : "badge"}`}>
                      {rec.priority === "HIGH" ? t("مهم", "High") : rec.priority === "MEDIUM" ? t("متوسط", "Medium") : t("کم", "Low")}
                    </span>
                  </div>
                  <h3 className="mt-2 font-bold">{isFa ? rec.titleFa : rec.titleEn}</h3>
                  <p className="mt-1 grow text-sm muted">{isFa ? rec.reasonFa : rec.reasonEn}</p>
                  <a className="link mt-3 inline-flex items-center gap-1.5 text-sm font-semibold" href={locPath(rec.href)}>
                    {t("انجام این گام", "Take this step")}
                    <Icon name="arrow" className="size-4 rtl:rotate-180" />
                  </a>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    );
  }

  function renderSkillsPanel() {
    const skillZone = SKILL_CARDS.some((s) => s.zone === zone) ? zone : "reading";
    const skills = roadmap.data?.input.skills ?? null;
    return (
      <div className="space-y-4">
        <p className="text-sm muted">
          {t("هر حوزه یک ایستگاه در محوطهٔ آکادمی دارد. نمره‌ها از آخرین کارنامهٔ منتشرشدهٔ شما خوانده می‌شوند.", "Each area is a station in the academy court. Scores come from your latest published report card.")}
        </p>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {SKILL_CARDS.map((skill) => {
            const active = skillZone === skill.zone;
            const score = skills ? skills[skill.key] : null;
            return (
              <button
                key={skill.key}
                type="button"
                onClick={() => goZone(skill.zone)}
                className="card flex flex-col p-4 text-start transition-colors hover:border-orange"
                style={active ? { borderColor: "#ff6b00" } : undefined}
                aria-pressed={active}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="grid size-10 place-items-center rounded bg-orange/15 text-orange">
                    <Icon name={skill.icon} />
                  </span>
                  {score !== null ? <span className="display text-2xl">{formatNumber(score, locale)}</span> : <Icon name="lock" className="size-5 opacity-50" />}
                </div>
                <h3 className="mt-2 font-bold">{isFa ? skill.label[0] : skill.label[1]}</h3>
                <p className="mt-1 grow text-xs leading-6 muted">{isFa ? skill.body[0] : skill.body[1]}</p>
                {score !== null && (
                  <div className="mt-3">
                    <Bar percent={score} label={`${isFa ? skill.label[0] : skill.label[1]} ${formatNumber(score, locale)}`} />
                  </div>
                )}
              </button>
            );
          })}
        </div>
        {authState === "student" && skills === null && (
          <Notice tone="info">{t("هنوز کارنامهٔ منتشرشده‌ای ندارید؛ پس از انتشار اولین کارنامه، نمرهٔ چهار مهارت اینجا نمایش داده می‌شود.", "You have no published report card yet; once the first one is published, your four skill scores appear here.")}</Notice>
        )}
        {authState === "guest" && needsLogin("نمرهٔ مهارت‌های شما پس از ورود و انتشار کارنامه اینجا نمایش داده می‌شود.", "Your skill scores appear here after signing in and once a report card is published.")}
        {wrongRoleNote}
        {authState === "student" && (
          <div className="flex flex-wrap gap-2">
            <a className="btn btn-outline btn-sm" href={href(locale, "/courses")}>
              {t("دوره‌های آموزشگاه", "Academy courses")}
            </a>
            <a className="btn btn-outline btn-sm" href={href(locale, "/finder")}>
              {t("دوره‌یاب", "Course finder")}
            </a>
          </div>
        )}
      </div>
    );
  }

  function renderAchievementsPanel() {
    if (!data) {
      return (
        <div className="space-y-4">
          {wrongRoleNote}
          {needsLogin("نشان‌های دستاورد شما با فعالیت در کلاس‌ها، آزمون‌ها و مأموریت‌ها باز می‌شوند. برای دیدن تالار خود وارد شوید.", "Your achievement badges unlock through classes, exams and missions. Sign in to enter your hall.")}
        </div>
      );
    }
    const unlocked = data.achievements.filter((a) => a.unlockedAt).length;
    return (
      <div className="space-y-4">
        <p className="text-sm muted">
          {t(`${formatNumber(unlocked, locale)} نشان از ${formatNumber(data.achievements.length, locale)} نشان باز شده است. نشان‌های پنهان تا زمان باز شدن نمایش داده نمی‌شوند.`, `${formatNumber(unlocked, locale)} of ${formatNumber(data.achievements.length, locale)} badges unlocked. Hidden badges stay concealed until they unlock.`)}
        </p>
        <div className="card p-4">
          <h3 className="font-bold">{streakCopy[locale].current} · {formatNumber(data.streak.current,locale)}</h3>
          <p className="my-1 text-sm">{streakCopy[locale].best} · {formatNumber(data.streak.best,locale)}</p>
          <p className="text-sm muted">{data.streak.activeToday?streakCopy[locale].today:streakCopy[locale].next}</p>
        </div>
        {[data.leaderboard,data.classLeaderboard].map(board => {
          if (!board?.enabled || !board.me) return null;
          const labels=rankCopy[locale];
          const rows=board.rows.some(r=>r.isMe) ? board.rows : [...board.rows,board.me];
          return <details key={board.scope} className="card p-4">
            <summary className="cursor-pointer font-bold">{board.scope==="CLASS"?labels.group:labels.academy} · {labels.rank} {formatNumber(board.me.rank,locale)}</summary>
            <table className="mt-4 w-full text-start text-sm">
              <thead><tr>{[labels.rank,labels.xp,labels.level].map(h=><th key={h} scope="col" className="py-2 text-start">{h}</th>)}</tr></thead>
              <tbody>{rows.map(r=><tr key={r.rank} className={r.isMe?"bg-orange/15 font-bold":""}>
                <th scope="row" className="py-2 text-start">{formatNumber(r.rank,locale)} {r.isMe && labels.you}</th>
                <td>{formatNumber(r.xp,locale)}</td><td>{formatNumber(r.level,locale)}</td>
              </tr>)}</tbody>
            </table>
            {board.history.length>0 && <table className="mt-5 w-full text-sm">
              <caption className="text-start font-bold">{labels.history}</caption>
              <thead><tr>{[labels.day,labels.rank,labels.xp].map(h=><th key={h} scope="col" className="py-2 text-start">{h}</th>)}</tr></thead>
              <tbody>{board.history.map(r=><tr key={r.createdAt}>
                <th scope="row" className="py-1 text-start">{new Date(r.createdAt).toLocaleDateString(isFa?"fa-IR":"en-GB",{timeZone:"Asia/Tehran"})}</th>
                <td>{formatNumber(r.rank,locale)}</td><td>{formatNumber(r.xp,locale)}</td>
              </tr>)}</tbody>
            </table>}
          </details>;
        })}
        {data.achievements.length === 0 ? (
          <div className="card border-dashed p-6 text-center text-sm muted">{t("هنوز نشانی تعریف نشده است.", "No badge has been defined yet.")}</div>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {data.achievements.map((a) => (
              <AchievementCard key={a.id} a={a} locale={locale} />
            ))}
          </ul>
        )}
      </div>
    );
  }

  function renderCertificatesPanel() {
    if (!data) {
      return (
        <div className="space-y-4">
          {wrongRoleNote}
          {needsLogin("گواهی‌های پایان دورهٔ شما با کد استعلام در این گالری نگه‌داری می‌شوند. برای دیدن آن‌ها وارد شوید.", "Your course completion certificates with verification codes live in this gallery. Sign in to view them.")}
          <div>
            <a className="link text-sm" href={href(locale, "/verify")}>
              {t("استعلام گواهی با کد", "Verify a certificate by code")}
            </a>
          </div>
        </div>
      );
    }
    if (certs.loading && !certs.data) return <Spinner label={t("در حال بارگذاری گواهی‌ها…", "Loading certificates…")} />;
    if (certs.error && !certs.data) {
      return (
        <Notice tone="bad">
          <span className="flex flex-wrap items-center justify-between gap-2">
            {t("گواهی‌ها بارگذاری نشد.", "Certificates could not be loaded.")}
            <button type="button" className="btn btn-outline btn-sm" onClick={certs.reload}>
              {t("تلاش دوباره", "Try again")}
            </button>
          </span>
        </Notice>
      );
    }
    const list = certs.data?.certificates ?? [];
    if (list.length === 0) {
      return (
        <div className="card border-dashed p-6 text-center">
          <p className="muted">{t("هنوز گواهی‌ای برای شما صادر نشده است. گواهی پایان دوره پس از تکمیل سطح و تأیید آموزشگاه صادر می‌شود.", "No certificate has been issued to you yet. A completion certificate is issued after you finish a level and the academy approves it.")}</p>
        </div>
      );
    }
    return (
      <ul className="grid gap-4 md:grid-cols-2">
        {list.map((c) => (
          <li key={c.id} className="card relative overflow-hidden p-5">
            <div className="pattern-brick pointer-events-none absolute inset-x-0 top-0 h-2 opacity-80" aria-hidden="true" />
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="eyebrow">{t("گواهی پایان دوره", "Course completion certificate")}</p>
                <h3 className="mt-1 text-lg font-bold">{isFa ? c.titleFa : c.titleEn}</h3>
                <p className="mt-1 text-sm muted">{isFa ? c.courseTitleFa : c.courseTitleEn}</p>
              </div>
              <span className="badge badge-orange">{c.levelCode}</span>
            </div>
            <dl className="mt-4 grid grid-cols-2 gap-2 text-xs">
              <div>
                <dt className="muted">{t("شمارهٔ گواهی", "Certificate number")}</dt>
                <dd className="mt-0.5 font-semibold" dir="ltr">
                  {c.certificateNumber}
                </dd>
              </div>
              <div>
                <dt className="muted">{t("تاریخ صدور", "Issue date")}</dt>
                <dd className="mt-0.5 font-semibold">{formatDate(c.issueDate, locale)}</dd>
              </div>
              <div className="col-span-2">
                <dt className="muted">{t("کد استعلام", "Verification code")}</dt>
                <dd className="mt-0.5 font-semibold" dir="ltr">
                  {c.verificationCode}
                </dd>
              </div>
            </dl>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <span className={`badge ${c.status === "VALID" ? "badge-ok" : "badge-bad"}`}>{c.status === "VALID" ? t("معتبر", "Valid") : t("لغوشده", "Revoked")}</span>
              <a className="link text-sm font-semibold" href={href(locale, `/verify?code=${encodeURIComponent(c.verificationCode)}`)}>
                {t("صفحهٔ استعلام", "Verification page")}
              </a>
            </div>
          </li>
        ))}
      </ul>
    );
  }

  function renderAvatarPanel() {
    if (!data) {
      return (
        <div className="space-y-4">
          {wrongRoleNote}
          <div className="grid gap-5 lg:grid-cols-[minmax(0,22rem)_1fr] lg:items-start">
            <div className="mx-auto w-full max-w-sm">
              <AvatarPortrait look={look} size={320} label={t("نمونهٔ آواتار پیش‌فرض", "Default avatar preview")} />
              <p className="mt-2 text-center text-xs muted">{t("نمونهٔ پیش‌فرض؛ آواتار شخصی شما پس از ورود ساخته می‌شود.", "Default preview; your own avatar is built after you sign in.")}</p>
            </div>
            <div>{needsLogin("در استودیوی آواتار می‌توانید چهرهٔ خود را بچرخانید، پوشش و لوازم خریداری‌شده را بپوشید و انتخاب‌ها را ماندگار کنید.", "In the avatar studio you can rotate your character, wear owned outfits and accessories, and keep your choices saved.")}</div>
          </div>
        </div>
      );
    }
    const equipped = data.profile.equipped ?? {};
    return (
      <div className="grid gap-5 lg:grid-cols-[minmax(0,26rem)_1fr] lg:items-start">
        <div className="space-y-3">
          {showScene ? (
            <SceneBoundary key={`avatar-${sceneKey}`} onError={() => setSceneFailed(true)}>
              <AvatarStage
                look={look}
                reducedMotion={env.reduced}
                lowPower={env.lowPower}
                labels={{
                  left: t("چرخش به چپ", "Rotate left"),
                  right: t("چرخش به راست", "Rotate right"),
                  spinOn: t("چرخش خودکار: روشن", "Auto-rotate: on"),
                  spinOff: t("چرخش خودکار: خاموش", "Auto-rotate: off"),
                  hint: t("برای چرخاندن، تصویر را بکشید", "Drag to rotate"),
                  scene: t("پیش‌نمایش سه‌بعدی آواتار", "3D avatar preview"),
                }}
              />
            </SceneBoundary>
          ) : (
            <div className="mx-auto w-full max-w-sm">
              <AvatarPortrait look={look} size={320} label={t("تصویر آواتار شما", "Your avatar portrait")} />
              <p className="mt-2 text-center text-xs muted">{t("نمای دوبعدی؛ همهٔ قابلیت‌های استودیو بدون WebGL در دسترس است.", "2D view; all studio features work without WebGL.")}</p>
            </div>
          )}
          <div className="card p-4">
            <p className="text-xs muted">{t("عنوان نمایشی فعلی", "Current display title")}</p>
            <p className="mt-1 font-bold">{equippedTitle ?? t("بدون عنوان", "No title")}</p>
            {equipped.FRAME && (
              <p className="mt-2 text-xs muted">{t("قاب طلایی روی تصویر دوبعدی و کارت نمایه نمایش داده می‌شود.", "Your frame appears on the 2D portrait and profile card.")}</p>
            )}
          </div>
        </div>

        <div className="space-y-3">
          <p className="text-sm muted">
            {t("مواردی که در فروشگاه خریده یا از صندوق‌ها گرفته‌اید اینجا قابل انتخاب‌اند. هر تغییر در حساب شما ذخیره می‌شود.", "Items you bought or won from chests can be selected here. Every change is saved to your account.")}
          </p>
          {AVATAR_SLOTS.map(({ slot, label, optional }) => {
            const currentSlug = equipped[slot] ?? null;
            const owned = data.inventory.filter((r) => r.item.slot === slot && r.item.kind !== "CHEST");
            const shop = data.shop.filter((i) => i.slot === slot && !i.owned);
            return (
              <div key={slot} className="card p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-bold">{isFa ? label[0] : label[1]}</h3>
                  {optional && currentSlug && (
                    <button type="button" className="btn btn-outline btn-sm" disabled={busy !== null} onClick={() => equip(slot, null)}>
                      {busy === `equip-${slot}-none` ? <Spinner /> : t("برداشتن", "Remove")}
                    </button>
                  )}
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {owned.length === 0 && <span className="text-xs muted">{t("هنوز آیتمی برای این بخش ندارید.", "You do not own an item for this slot yet.")}</span>}
                  {owned.map((row) => {
                    const active = currentSlug === row.item.slug;
                    return (
                      <button
                        key={row.itemId}
                        type="button"
                        disabled={busy !== null || active}
                        onClick={() => equip(slot, row.item)}
                        aria-pressed={active}
                        className={`badge ${active ? "badge-orange" : "badge-info"} px-3 py-1.5 text-sm`}
                        title={isFa ? (row.item.descriptionFa ?? "") : (row.item.descriptionEn ?? "")}
                      >
                        {active ? "✓ " : ""}
                        {isFa ? row.item.nameFa : row.item.nameEn}
                      </button>
                    );
                  })}
                </div>
                {shop.length > 0 && (
                  <div className="mt-3 border-t pt-3" style={{ borderColor: "var(--line)" }}>
                    <p className="mb-2 text-xs muted">{t("قفل — در فروشگاه جایزه:", "Locked — available in the reward shop:")}</p>
                    <div className="flex flex-wrap gap-2">
                      {shop.map((item) => (
                        <button key={item.id} type="button" className="badge opacity-70" onClick={() => goZone("shop")} title={t("رفتن به فروشگاه", "Go to the shop")}>
                          <Icon name="lock" className="size-3" />
                          {isFa ? item.nameFa : item.nameEn} · {formatNumber(item.priceCoins ?? 0, locale)} {t("سکه", "coins")}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
          <p className="text-xs muted">{t("آیتم‌های «پوسته» ظاهر میز کار را تغییر می‌دهند و از بخش تنظیمات میز کار قابل انتخاب‌اند.", "Theme items change the look of your portal and can be chosen from portal settings.")}</p>
        </div>
      </div>
    );
  }

  function renderShopPanel() {
    if (!data) {
      return (
        <div className="space-y-4">
          {wrongRoleNote}
          {needsLogin("فروشگاه جایزه با سکه‌های مجازی فعالیت می‌کند که از مأموریت‌ها، دستاوردها و رویدادها به دست می‌آیند. برای دیدن موجودی و آیتم‌ها وارد شوید.", "The reward shop uses virtual coins earned from missions, achievements and events. Sign in to see your balance and items.")}
        </div>
      );
    }
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm muted">
            {t("جایزه‌ها کاملاً مجازی‌اند و ارزش مالی ندارند. خرید فقط با سکهٔ جایزه انجام می‌شود.", "Rewards are entirely virtual and have no monetary value. Purchases use reward coins only.")}
          </p>
          <span className="badge badge-warn">
            <Icon name="coin" className="size-4" />
            {t("موجودی", "Balance")}: {formatNumber(data.profile.coins, locale)}
          </span>
        </div>

        <section>
          <h2 className="mb-3 text-lg font-bold">{t("آیتم‌های فروشگاه", "Shop items")}</h2>
          {data.shop.length === 0 ? (
            <div className="card border-dashed p-6 text-center text-sm muted">{t("فروشگاه در حال حاضر آیتمی برای فروش ندارد.", "The shop has no items for sale right now.")}</div>
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {data.shop.map((item) => {
                const name = isFa ? item.nameFa : item.nameEn;
                const desc = isFa ? item.descriptionFa : item.descriptionEn;
                const price = item.priceCoins ?? 0;
                const affordable = data.profile.coins >= price;
                const slotName = SLOT_NAMES[item.slot] ?? [item.slot, item.slot];
                return (
                  <li key={item.id} className="card flex flex-col p-4">
                    <div className="flex items-start justify-between gap-2">
                      <span className={`badge ${rarityClass(item.rarity)}`}>{rarityLabel(item.rarity, locale)}</span>
                      <span className="text-xs muted">{isFa ? slotName[0] : slotName[1]}</span>
                    </div>
                    <h3 className="mt-2 font-bold">{name}</h3>
                    {desc && <p className="mt-1 grow text-xs leading-6 muted">{desc}</p>}
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 text-sm font-semibold">
                        <Icon name="coin" className="size-4 text-orange" />
                        {formatNumber(price, locale)} {t("سکه", "coins")}
                      </span>
                      {item.owned ? (
                        <span className="badge badge-ok">{t("خریداری‌شده", "Owned")}</span>
                      ) : (
                        <button type="button" className="btn btn-sm" disabled={busy !== null || !affordable} onClick={() => purchase(item)}>
                          {busy === `buy-${item.id}` ? <Spinner /> : affordable ? t("خرید", "Buy") : t("سکهٔ کافی ندارید", "Not enough coins")}
                        </button>
                      )}
                    </div>
                    {item.owned && item.slot !== "CHEST" && item.slot !== "THEME" && (
                      <button type="button" className="link mt-2 self-start text-xs font-semibold" onClick={() => goZone("avatar")}>
                        {t("پوشیدن در استودیوی آواتار", "Wear in the avatar studio")}
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section>
          <h2 className="mb-3 text-lg font-bold">{t("صندوق‌های جایزه", "Reward chests")}</h2>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {data.chests.map((chest) => {
              const name = isFa ? chest.nameFa : chest.nameEn;
              const desc = isFa ? chest.descriptionFa : chest.descriptionEn;
              return (
                <li key={chest.id} className="card flex flex-col p-4">
                  <div className="flex items-center gap-2">
                    <span className="grid size-10 place-items-center rounded bg-turquoise/15 text-turquoise">
                      <Icon name="spark" />
                    </span>
                    <h3 className="font-bold">{name}</h3>
                  </div>
                  {desc && <p className="mt-2 grow text-xs leading-6 muted">{desc}</p>}
                  <div className="mt-3">
                    {!chest.owned ? (
                      <span className="badge">
                        <Icon name="lock" className="size-3" />
                        {t("در اختیار ندارید — از رویدادها یا مأموریت‌ها", "Not owned — from events or missions")}
                      </span>
                    ) : chest.openedAt ? (
                      <span className="badge badge-ok">{t(`باز شده در ${formatDate(chest.openedAt, locale)}`, `Opened on ${formatDate(chest.openedAt, locale)}`)}</span>
                    ) : (
                      <button type="button" className="btn btn-sm" disabled={busy !== null} onClick={() => openChest(chest)}>
                        {busy === `chest-${chest.id}` ? <Spinner /> : t("باز کردن صندوق", "Open chest")}
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      </div>
    );
  }

  function renderMissionsPanel() {
    if (!data) {
      return (
        <div className="space-y-4">
          {wrongRoleNote}
          {needsLogin("مأموریت‌های روزانه، هفتگی و فصلی با فعالیت واقعی شما در میز کار پیش می‌روند و پاداش آن‌ها تجربه و سکهٔ مجازی است. برای دیدن مرکز مأموریت‌ها وارد شوید.", "Daily, weekly and seasonal missions advance with your real portal activity and reward XP and virtual coins. Sign in to see the mission hub.")}
        </div>
      );
    }
    return (
      <div className="space-y-4">
        <p className="text-sm muted">
          {t("پیشرفت هر مأموریت از رویدادهای واقعی حساب شما (ورود، تحویل تکلیف، آزمون و…) به‌روز می‌شود. پاداش‌ها مجازی‌اند.", "Each mission advances from real events on your account (sign-in, assignment submissions, exams…). Rewards are virtual.")}
        </p>
        {data.missions.length === 0 ? (
          <div className="card border-dashed p-6 text-center text-sm muted">{t("مأموریت فعالی وجود ندارد.", "There are no active missions.")}</div>
        ) : (
          <ul className="grid gap-3 md:grid-cols-2">
            {data.missions.map((m) => {
              const total = m.progress?.target ?? m.target;
              const done = Math.min(total, m.progress?.progress ?? 0);
              const percent = total > 0 ? (done / total) * 100 : 0;
              const complete = Boolean(m.progress?.completedAt);
              const claimed = Boolean(m.progress?.claimedAt);
              const period = PERIOD_NAMES[m.period] ?? [m.period, m.period];
              return (
                <li key={m.id} className="card flex flex-col p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="badge badge-info">{isFa ? period[0] : period[1]}</span>
                    <span className="inline-flex items-center gap-2 text-xs muted">
                      <span>+{formatNumber(m.rewardXp, locale)} XP</span>
                      <span>+{formatNumber(m.rewardCoins, locale)} {t("سکه", "coins")}</span>
                    </span>
                  </div>
                  <h3 className="mt-2 font-bold">{isFa ? m.titleFa : m.titleEn}</h3>
                  <p className="mt-1 grow text-sm muted">{isFa ? m.descriptionFa : m.descriptionEn}</p>
                  <div className="mt-3">
                    <div className="mb-1 flex items-center justify-between text-xs muted">
                      <span>
                        {t("پیشرفت", "Progress")}: {formatNumber(done, locale)} / {formatNumber(total, locale)}
                      </span>
                      {claimed && <span className="badge badge-ok">{t("دریافت‌شده", "Claimed")}</span>}
                    </div>
                    <Bar percent={percent} label={isFa ? m.titleFa : m.titleEn} />
                  </div>
                  <div className="mt-3">
                    {complete && !claimed && m.progress ? (
                      <button type="button" className="btn btn-sm" disabled={busy !== null} onClick={() => claimMission(m)}>
                        {busy === `mission-${m.id}` ? <Spinner /> : t("دریافت پاداش", "Claim reward")}
                      </button>
                    ) : !complete ? (
                      <span className="text-xs muted">{t("برای دریافت پاداش، مأموریت را کامل کنید.", "Complete the mission to claim its reward.")}</span>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    );
  }

  function renderSeasonsPanel() {
    const events = data?.events ?? [];
    const now = Date.now();
    return (
      <div className="space-y-5">
        <div className="card-quiet arch flex flex-col gap-4 p-5 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="text-lg font-bold">{t("نور روز و شب", "Day and night lighting")}</h2>
            <p className="mt-1 max-w-xl text-sm muted">
              {t("نورپردازی محوطه بر پایهٔ ساعت محلی تنظیم می‌شود و با دکمهٔ زیر می‌توانید آن را تغییر دهید. در شب چراغ‌ها و ستاره‌ها روشن می‌شوند.", "The court lighting follows your local time and you can switch it below. At night the lanterns and stars come on.")}
            </p>
          </div>
          <button type="button" className="btn btn-outline self-start md:self-auto" onClick={() => { setNightTouched(true); setNight((n) => !n); }}>
            <Icon name={night ? "sun" : "moon"} className="size-4" />
            {night ? t("نمایش نور روز", "Switch to daylight") : t("نمایش نور شب", "Switch to night")}
          </button>
        </div>

        {!data ? (
          <>
            {wrongRoleNote}
            {needsLogin("رویدادهای فصلی فعال و محیط ویژهٔ آن‌ها پس از ورود نمایش داده می‌شود.", "Active seasonal events and their themed environment appear after you sign in.")}
          </>
        ) : (
          <>
            <section>
              <h2 className="mb-3 text-lg font-bold">{t("رویداد فصلی فعال", "Active seasonal event")}</h2>
              {data.activeSeason ? (
                <div className="card p-5" style={{ borderInlineStartWidth: 4, borderInlineStartColor: seasonColor(data.activeSeason.theme) }}>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="badge badge-orange">{t("در حال اجرا", "Live now")}</span>
                    <span className="text-xs muted">{t(`موضوع: ${data.activeSeason.theme}`, `Theme: ${data.activeSeason.theme}`)}</span>
                  </div>
                  <h3 className="mt-2 text-xl font-bold">{isFa ? data.activeSeason.titleFa : data.activeSeason.titleEn}</h3>
                  <p className="mt-2 text-sm muted">{isFa ? data.activeSeason.descriptionFa : data.activeSeason.descriptionEn}</p>
                  <p className="mt-3 text-xs muted">
                    {t(`از ${formatDate(data.activeSeason.startsAt, locale)} تا ${formatDate(data.activeSeason.endsAt, locale)}`, `From ${formatDate(data.activeSeason.startsAt, locale)} to ${formatDate(data.activeSeason.endsAt, locale)}`)}
                  </p>
                  <p className="mt-2 text-xs muted">
                    {on3d
                      ? t("در محوطهٔ سه‌بعدی، ذرات هم‌رنگ موضوع این فصل در هوا می‌چرخند.", "In the 3D court, particles in this season's colour drift through the air.")
                      : t("محیط سه‌بعدی فصلی وقتی WebGL در دسترس باشد نمایش داده می‌شود.", "The seasonal 3D atmosphere appears when WebGL is available.")}
                  </p>
                </div>
              ) : (
                <div className="card border-dashed p-6 text-center text-sm muted">{t("هیچ رویداد فصلی در حال اجرا نیست.", "No seasonal event is running right now.")}</div>
              )}
            </section>
            <section>
              <h2 className="mb-3 text-lg font-bold">{t("همهٔ رویدادهای فعال سیستم", "All enabled events")}</h2>
              {events.length === 0 ? (
                <div className="card border-dashed p-6 text-center text-sm muted">{t("رویدادی ثبت نشده است.", "No event has been recorded.")}</div>
              ) : (
                <ul className="grid gap-3 md:grid-cols-2">
                  {events.map((ev) => {
                    const starts = new Date(ev.startsAt).getTime();
                    const ends = new Date(ev.endsAt).getTime();
                    const state = now < starts ? t("به‌زودی", "Upcoming") : now > ends ? t("پایان‌یافته", "Ended") : t("فعال", "Active");
                    return (
                      <li key={ev.id} className="card p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h3 className="font-bold">{isFa ? ev.titleFa : ev.titleEn}</h3>
                          <span className={`badge ${state === t("فعال", "Active") ? "badge-ok" : "badge"}`}>{state}</span>
                        </div>
                        <p className="mt-1 text-sm muted">{isFa ? ev.descriptionFa : ev.descriptionEn}</p>
                        <p className="mt-2 text-xs muted">
                          {formatDate(ev.startsAt, locale)} — {formatDate(ev.endsAt, locale)}
                        </p>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </>
        )}
      </div>
    );
  }

  const panelTitle = ZONE_NAMES[zone];

  return (
    <div>
      {/* Hero */}
      <header className="relative overflow-hidden border-b bg-charcoal text-ivory rule">
        <div className="arch pointer-events-none absolute inset-0" aria-hidden="true" />
        <div className="pattern-brick pointer-events-none absolute inset-0 opacity-40" aria-hidden="true" />
        <div className="relative mx-auto max-w-6xl px-5 py-10 md:px-8 md:py-14">
          <p className="eyebrow mb-2">{t("آکادمی مجازی", "Virtual academy")}</p>
          <h1 className="display max-w-3xl text-3xl md:text-5xl">{t("محوطهٔ دیجیتال فراست‌پژوه", "The digital court of Ferasat Pajouh")}</h1>
          <p className="mt-4 max-w-2xl text-lg text-ivory/80">
            {t(
              "معماری بازار تبریز را به یک فضای تعاملی برای دیدن مسیر یادگیری، مهارت‌ها، دستاوردها، گواهی‌ها و آواتار شما تبدیل کرده‌ایم؛ متصل به دادهٔ واقعی میز کار.",
              "We have extended the architecture of the Tabriz bazaar into an interactive space for your learning path, skills, achievements, certificates and avatar — connected to your real portal data.",
            )}
          </p>
          <div className="mt-5 flex flex-wrap items-center gap-2 text-sm">
            {data ? (
              <>
                <span className="rounded-full bg-ivory/10 px-3 py-1">{t("سطح", "Level")} {formatNumber(data.profile.level, locale)}</span>
                <span className="rounded-full bg-ivory/10 px-3 py-1">{formatNumber(data.profile.xp, locale)} XP</span>
                <span className="rounded-full bg-ivory/10 px-3 py-1">{formatNumber(data.profile.coins, locale)} {t("سکه", "coins")}</span>
                {equippedTitle && <span className="rounded-full bg-orange/25 px-3 py-1">{equippedTitle}</span>}
              </>
            ) : (
              <>
                <a className="btn" href={href(locale, "/login")}>
                  {t("ورود به میز کار", "Sign in")}
                </a>
                <a className="btn border border-ivory/30 text-ivory hover:bg-ivory/10" href={href(locale, "/register")}>
                  {t("ثبت‌نام زبان‌آموز", "Register")}
                </a>
              </>
            )}
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-5 py-6 md:px-8">
        {/* 3D court + fallback atlas */}
        {!env.ready ? (
          <div className="grid h-[18rem] place-items-center rounded-2xl border text-sm muted" style={{ borderColor: "var(--line)", background: "var(--panel)" }}>
            <Spinner label={t("در حال آماده‌سازی محوطه…", "Preparing the court…")} />
          </div>
        ) : showScene ? (
          <section aria-label={t("محوطهٔ سه‌بعدی آکادمی", "3D academy court")} className="relative h-[24rem] overflow-hidden rounded-2xl border sm:h-[30rem] md:h-[34rem]" style={{ borderColor: "var(--line)", background: "#e9dcc6" }}>
            <SceneBoundary key={sceneKey} onError={() => setSceneFailed(true)}>
              <SceneHost
                locale={locale}
                zone={zone}
                onZone={goZone}
                night={night}
                look={look}
                levels={sceneLevels}
                seasonTheme={seasonTheme}
                lowPower={env.lowPower}
                reducedMotion={env.reduced}
                onContextLost={() => setSceneKey((k) => k + 1)}
              />
            </SceneBoundary>
            <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-start justify-between gap-2 p-3">
              <p className="pointer-events-auto max-w-[15rem] rounded-lg bg-charcoal/80 px-3 py-1.5 text-xs text-ivory backdrop-blur-sm sm:max-w-none">
                {t("روی نشان‌های محوطه بزنید یا از زبانه‌های زیر بخش را عوض کنید.", "Select a marker in the court or use the tabs below.")}
              </p>
              <div className="pointer-events-auto flex flex-wrap justify-end gap-2">
                {zone !== "hall" && (
                  <button type="button" className="btn btn-sm bg-ivory/90 text-charcoal" onClick={() => goZone("hall")}>
                    {t("نمای کلی", "Overview")}
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-sm bg-ivory/90 text-charcoal"
                  aria-pressed={night}
                  onClick={() => {
                    setNightTouched(true);
                    setNight((n) => !n);
                  }}
                >
                  <Icon name={night ? "moon" : "sun"} className="size-4" />
                  {night ? t("شب", "Night") : t("روز", "Day")}
                </button>
              </div>
            </div>
          </section>
        ) : (
          <section aria-label={t("نقشهٔ دوبعدی آکادمی", "2D academy map")} className="relative overflow-hidden rounded-2xl border p-4 sm:p-6" style={{ borderColor: "var(--line)", background: "linear-gradient(160deg, #f1eadc, #e6d8c2)" }}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-charcoal">{t("نقشهٔ آکادمی (نمای دوبعدی)", "Academy map (2D view)")}</h2>
                <p className="mt-1 max-w-2xl text-sm text-stone">
                  {sceneFailed
                    ? t("نمایش سه‌بعدی در این دستگاه در دسترس نیست؛ همهٔ بخش‌ها در نمای دوبعدی کار می‌کنند.", "The 3D view is unavailable on this device; every section still works in the 2D view.")
                    : t("مرورگر شما WebGL را در اختیار ندارد؛ همهٔ بخش‌ها بدون صحنهٔ سه‌بعدی کار می‌کنند.", "Your browser does not offer WebGL; every section works without the 3D scene.")}
                </p>
              </div>
              {env.webgl && sceneFailed && (
                <button type="button" className="btn btn-sm btn-outline" onClick={() => { setSceneFailed(false); setSceneKey((k) => k + 1); }}>
                  {t("تلاش دوباره برای نمایش سه‌بعدی", "Try 3D again")}
                </button>
              )}
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
              {TABS.map((tab) => {
                const target: VirtualZone = tab.key === "skills" ? "reading" : tab.zones[0];
                const active = activeTab === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => goZone(target)}
                    aria-pressed={active}
                    id={`va-tab-${tab.key}`}
                    aria-controls="va-panel"
                    className="flex items-center gap-2 rounded-xl border px-3 py-2.5 text-start text-sm font-semibold transition-colors"
                    style={{ background: active ? "#211f1b" : "rgba(255,253,248,0.86)", color: active ? "#f7f3ea" : "#211f1b", borderColor: active ? "#ff6b00" : "rgba(21,20,18,0.16)" }}
                  >
                    <Icon name={tab.icon} className={`size-4 ${active ? "text-orange" : ""}`} />
                    <span className="min-w-0 truncate">{isFa ? tab.label[0] : tab.label[1]}</span>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* Section tabs */}
        {showScene && <nav aria-label={t("بخش‌های آکادمی مجازی", "Virtual academy sections")} className="mt-4 overflow-x-auto pb-1">
          <div className="flex flex-wrap gap-2" role="tablist" aria-label={t("بخش‌ها", "Sections")}>
            {TABS.map((tab) => {
              const active = activeTab === tab.key;
              const target: VirtualZone = tab.key === "skills" ? (SKILL_CARDS.some((s) => s.zone === zone) ? zone : "reading") : tab.zones[0];
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  id={`va-tab-${tab.key}`}
                  aria-selected={active}
                  aria-controls="va-panel"
                  onClick={() => goZone(target)}
                  className="inline-flex items-center gap-2 rounded-full border px-3.5 py-2 text-sm font-semibold transition-colors"
                  style={{ background: active ? "#ff6b00" : "var(--panel)", color: active ? "var(--color-charcoal)" : "var(--ink)", borderColor: active ? "#ff6b00" : "var(--line)" }}
                >
                  <Icon name={tab.icon} className="size-4" />
                  {isFa ? tab.label[0] : tab.label[1]}
                </button>
              );
            })}
          </div>
        </nav>}

        {/* Panel */}
        <section ref={panelRef} id="va-panel" role={showScene ? "tabpanel" : "region"} aria-labelledby={`va-tab-${activeTab}`} className="mt-5" style={{ scrollMarginTop: "5.5rem" }}>
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="eyebrow mb-1">{t("آکادمی مجازی", "Virtual academy")}</p>
              <h2 className="display text-2xl md:text-3xl">{isFa ? panelTitle[0] : panelTitle[1]}</h2>
            </div>
            {data?.activeSeason && (
              <span className="badge badge-orange">
                <Icon name="spark" className="size-3.5" />
                {isFa ? data.activeSeason.titleFa : data.activeSeason.titleEn}
              </span>
            )}
          </div>

          <Flash error={flash.error} ok={flash.ok} onClear={flash.clear} locale={locale} />

          <div className="mt-4">
            {zone === "hall" && renderOverviewPanel()}
            {zone === "path" && renderPathPanel()}
            {(zone === "reading" || zone === "writing" || zone === "speaking" || zone === "listening") && renderSkillsPanel()}
            {zone === "achievements" && renderAchievementsPanel()}
            {zone === "certificates" && renderCertificatesPanel()}
            {zone === "avatar" && renderAvatarPanel()}
            {zone === "shop" && renderShopPanel()}
            {zone === "missions" && renderMissionsPanel()}
            {zone === "seasons" && renderSeasonsPanel()}
          </div>
        </section>

        <p className="mt-8 text-xs muted">
          {t(
            "آکادمی مجازی یک ماژول مستقل است؛ اگر WebGL در دسترس نباشد یا صفحه هنگام آزمون و کارهای مدیریتی باز نشود، میز کار آموزشی و آزمون‌ها بدون آن کاملاً کار می‌کنند.",
            "The virtual academy is an independent module; if WebGL is unavailable or while you are in exams and admin workflows, the educational portal and exams work fully without it.",
          )}
        </p>
      </div>

      {/* Reward overlay */}
      {reward && (
        <div className="fixed inset-0 z-[70] grid place-items-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-label={reward.title}>
          <div className="card rise relative w-full max-w-sm overflow-hidden p-6 text-center">
            <div className="pattern-brick pointer-events-none absolute inset-0 opacity-25" aria-hidden="true" />
            <div className="relative">
              <div className="mx-auto grid size-16 place-items-center rounded-full bg-orange/15 text-orange">
                <Icon name="spark" className="size-8" />
              </div>
              <h2 className="mt-3 text-xl font-bold">{reward.title}</h2>
              <p className="mt-2 text-sm muted">{reward.detail}</p>
              <button type="button" className="btn mt-5" onClick={() => setReward(null)}>
                {t("ادامه", "Continue")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function AchievementCard({ a, locale }: { a: AchievementRow; locale: Locale }) {
  const isFa = locale === "fa";
  const unlocked = Boolean(a.unlockedAt);
  const hidden = a.hidden;
  return (
    <li
      className={`card flex flex-col p-4 ${hidden ? "opacity-70" : ""}`}
      style={unlocked ? { borderColor: "var(--color-turquoise, #167d78)" } : undefined}
    >
      <div className="flex items-start justify-between gap-2">
        <span className={`grid size-11 place-items-center rounded-full ${unlocked ? "bg-turquoise/15 text-turquoise" : "bg-black/5 opacity-60"}`}>
          <Icon name={unlocked ? a.icon || "star" : hidden ? "help" : "lock"} />
        </span>
        {unlocked ? (
          <span className="badge badge-ok">{isFa ? "باز شده" : "Unlocked"}</span>
        ) : (
          <span className="badge">{hidden ? (isFa ? "پنهان" : "Hidden") : isFa ? "قفل" : "Locked"}</span>
        )}
      </div>
      <h3 className="mt-2 font-bold">{isFa ? a.titleFa : a.titleEn}</h3>
      <p className="mt-1 grow text-xs leading-6 muted">{isFa ? a.descriptionFa : a.descriptionEn}</p>
      {!hidden && (a.xpReward > 0 || a.coinReward > 0) && (
        <p className="mt-2 text-xs muted">
          {a.xpReward > 0 ? `+${formatNumber(a.xpReward, locale)} XP` : ""}
          {a.xpReward > 0 && a.coinReward > 0 ? " · " : ""}
          {a.coinReward > 0 ? `+${formatNumber(a.coinReward, locale)} ${isFa ? "سکه" : "coins"}` : ""}
        </p>
      )}
      {unlocked && a.unlockedAt && (
        <p className="mt-2 text-xs muted">
          {isFa ? "تاریخ باز شدن: " : "Unlocked: "}
          {formatDate(a.unlockedAt, locale)}
        </p>
      )}
    </li>
  );
}

export default VirtualAcademy;
