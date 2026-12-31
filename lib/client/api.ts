"use client";

import { registrationCopy } from "@/content/copy";
import { useCallback, useEffect, useState } from "react";

export class ApiClientError extends Error {
  constructor(
    public status: number,
    public code: string,
    public details?: unknown,
  ) {
    super(code);
  }
}

const BASE = "/api/v1";

async function request<T>(method: string, path: string, body?: unknown, signal?: AbortSignal, absolute = false): Promise<T> {
  const init: RequestInit = { method, credentials: "same-origin", headers: {}, signal, cache: "no-store" };
  if (body instanceof FormData) {
    init.body = body;
  } else if (body !== undefined) {
    init.headers = { "Content-Type": "application/json" };
    init.body = JSON.stringify(body);
  }
  let response: Response;
  try {
    response = await fetch(absolute ? path : `${BASE}/${path.replace(/^\/+/, "")}`, init);
  } catch (error) {
    if ((error as Error)?.name === "AbortError") throw error;
    throw new ApiClientError(0, "NETWORK_ERROR");
  }
  let payload: unknown = null;
  const text = await response.text();
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = null;
    }
  }
  if (!response.ok) {
    const data = (payload ?? {}) as { error?: string; details?: unknown };
    throw new ApiClientError(response.status, data.error || "INTERNAL_ERROR", data.details);
  }
  return payload as T;
}

export const apiGet = <T,>(path: string, signal?: AbortSignal) => request<T>("GET", path, undefined, signal);
export const apiPost = <T,>(path: string, body: unknown = {}) => request<T>("POST", path, body);
export const apiPut = <T,>(path: string, body: unknown = {}) => request<T>("PUT", path, body);
export const apiPatch = <T,>(path: string, body: unknown = {}) => request<T>("PATCH", path, body);
export const apiDelete = <T,>(path: string) => request<T>("DELETE", path);

export async function uploadFile(file: File | Blob, purpose: string, filename?: string): Promise<{ id: string; originalName: string; mime: string; size: number }> {
  const form = new FormData();
  form.set("file", file, filename ?? (file instanceof File ? file.name : "recording.webm"));
  form.set("purpose", purpose);
  return request<{ file: { id: string; originalName: string; mime: string; size: number } }>("POST", "/api/files", form, undefined, true).then((r) => r.file);
}

/** Data fetching hook with reload and abort on unmount. Pass null to skip fetching. */
export function useApi<T>(path: string | null, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<ApiClientError | null>(null);
  const [loading, setLoading] = useState<boolean>(Boolean(path));
  const [nonce, setNonce] = useState(0);

  // biome-ignore lint/correctness/useExhaustiveDependencies: nonce is the reload trigger
  useEffect(() => {
    if (!path) {
      setData(null);
      setError(null);
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    apiGet<T>(path, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        setData(result);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted || (err as Error)?.name === "AbortError") return;
        const e = err instanceof ApiClientError ? err : new ApiClientError(0, "NETWORK_ERROR");
        setError(e);
        setLoading(false);
      });
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, nonce, ...deps]);

  const reload = useCallback(() => setNonce((n) => n + 1), []);
  useEffect(() => {
    if (!path || !(path.includes("conversations") || path === "notifications" || path.includes("tickets"))) return;
    window.addEventListener("fp-inbox", reload);
    return () => window.removeEventListener("fp-inbox", reload);
  }, [path, reload]);
  return { data, error, loading, reload, setData };
}

export function errorMessage(error: unknown, locale: string): string {
  const isFa = locale === "fa";
  if (!(error instanceof ApiClientError)) return isFa ? "خطایی رخ داد. دوباره تلاش کنید." : "Something went wrong. Please try again.";
  const map: Record<string, [string, string]> = {
    REGISTRATION_CLOSED: ["ثبت‌نام فعلاً بسته است.", "Registration is currently closed."],
    NETWORK_ERROR: ["ارتباط با سرور برقرار نشد. اتصال اینترنت را بررسی کنید.", "Could not reach the server. Check your connection."],
    UNAUTHENTICATED: ["نشست شما منقضی شده است. دوباره وارد شوید.", "Your session has expired. Please sign in again."],
    FORBIDDEN: ["اجازهٔ دسترسی به این بخش را ندارید.", "You do not have access to this section."],
    NOT_FOUND: ["مورد درخواستی پیدا نشد.", "The requested item was not found."],
    VALIDATION_ERROR: ["اطلاعات واردشده کامل یا درست نیست.", "Some fields are missing or invalid."],
    RATE_LIMITED: ["درخواست‌های بیش از حد. کمی بعد دوباره تلاش کنید.", "Too many requests. Please try again shortly."],
    ACCOUNT_ALREADY_EXISTS: ["حسابی با این مشخصات از قبل وجود دارد.", "An account with these details already exists."],
    INVALID_CREDENTIALS: ["شمارهٔ همراه/کد ملی یا گذرواژه درست نیست.", "The identifier or password is not correct."],
    ACCOUNT_SUSPENDED: ["این حساب غیرفعال شده است. با آموزشگاه تماس بگیرید.", "This account is inactive. Please call the academy."],
    ACCOUNT_PENDING: ["این حساب هنوز فعال نشده است.", "This account is not active yet."],
    ALREADY_EXISTS: ["این مورد از قبل ثبت شده است.", "This item already exists."],
    CLASS_FULL: ["ظرفیت کلاس پر است.", "The class is full."],
    DUPLICATE_REGISTRATION: [registrationCopy.duplicate.fa,registrationCopy.duplicate.en],
    ALREADY_ENROLLED: ["زبان‌آموز از قبل در این کلاس ثبت‌نام شده است.", "The student is already enrolled in this class."],
    CLASS_LEVEL_MISMATCH: ["کلاس با دورهٔ درخواستی مطابقت ندارد.", "This class does not match the requested course."],
    PREREQUISITE_NOT_MET: ["پیش‌نیازهای دوره کامل نشده است.", "Course prerequisites are not met."],
    SCHEDULE_CONFLICT: ["این زمان با برنامهٔ دیگری تداخل دارد.", "This time conflicts with another session."],
    OVERRIDE_REASON_REQUIRED: ["برای نادیده گرفتن تداخل، دلیل لازم است.", "A reason is required to override the conflict."],
    OVERRIDE_NOT_AUTHORIZED: ["اجازهٔ نادیده گرفتن تداخل را ندارید.", "You are not allowed to override this conflict."],
    EXAM_ALREADY_SUBMITTED: ["این آزمون قبلاً تحویل داده شده است.", "This exam was already submitted."],
    EXAM_EXPIRED: ["مهلت آزمون به پایان رسیده است.", "The exam time has expired."],
    ATTEMPT_NOT_FOUND: ["تلاش آزمون پیدا نشد.", "Exam attempt not found."],
    EXAM_NOT_AVAILABLE: ["این آزمون در حال حاضر در دسترس نیست.", "This exam is not available right now."],
    FILE_TOO_LARGE: ["حجم فایل بیش از حد مجاز است.", "The file is larger than the allowed limit."],
    FILE_TYPE_NOT_ALLOWED: ["این نوع فایل مجاز نیست.", "This file type is not allowed."],
    INVALID_TODAY: ["امروز امکان ثبت این مورد نیست.", "This cannot be recorded today."],
    ALREADY_REVERSED: ["این پرداخت قبلاً برگشت خورده است.", "This payment was already reversed."],
    PAYMENT_EXCEEDS_OUTSTANDING: ["مبلغ پرداخت بیشتر از ماندهٔ صورتحساب است.", "The payment exceeds the outstanding balance."],
    ALREADY_RESOLVED: ["این مورد قبلاً بررسی شده است.", "This item was already resolved."],
    RECOVERY_ALREADY_HANDLED: ["این درخواست بازیابی قبلاً بررسی شده است.", "This recovery request was already handled."],
    RECOVERY_REQUEST_STALE: ["درخواست بازیابی قدیمی است؛ زبان‌آموز باید درخواست تازه ثبت کند.", "The recovery request is stale; the learner must submit a new one."],
    TOKEN_INVALID_OR_EXPIRED: ["کد بازیابی نامعتبر یا منقضی شده است.", "The recovery code is invalid or has expired."],
    NOT_ENOUGH_COINS: ["سکهٔ کافی ندارید.", "You do not have enough coins."],
    ALREADY_OWNED: ["این آیتم را از قبل دارید.", "You already own this item."],
    ITEM_NOT_OWNED: ["این آیتم را ندارید.", "You do not own this item."],
    ITEM_NOT_AVAILABLE: ["این آیتم در دسترس نیست.", "This item is not available."],
    MISSION_NOT_COMPLETED: ["این مأموریت هنوز کامل نشده است.", "This mission is not complete yet."],
    ALREADY_CLAIMED: ["این جایزه قبلاً دریافت شده است.", "This reward was already claimed."],
    CHEST_NOT_OWNED: ["صندوقی برای باز کردن ندارید.", "You have no chest to open."],
    START_MINUTE_OUT_OF_RANGE: ["ساعت شروع در بازهٔ مجاز نیست.", "The start time is outside the allowed range."],
    UNKNOWN_ACTION: ["عملیات نامعتبر است.", "Unknown action."],
  };
  const entry = map[error.code];
  if (entry) return isFa ? entry[0] : entry[1];
  if (error.status === 403) return isFa ? "اجازهٔ انجام این کار را ندارید." : "You are not allowed to do that.";
  if (error.status === 404) return isFa ? "مورد درخواستی پیدا نشد." : "The requested item could not be found.";
  if (error.status >= 500) return isFa ? "خطای سرور. کمی بعد دوباره تلاش کنید." : "Server error. Please try again shortly.";
  return isFa ? `خطا: ${error.code}` : `Error: ${error.code}`;
}

/** Field-level validation messages from an ApiClientError, if any. */
export function fieldErrors(error: unknown): Record<string, string> {
  if (error instanceof ApiClientError && error.details && typeof error.details === "object" && !Array.isArray(error.details)) {
    return error.details as Record<string, string>;
  }
  return {};
}
