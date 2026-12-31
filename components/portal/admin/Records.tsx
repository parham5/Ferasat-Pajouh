"use client";
import { useState, useRef, type FormEvent } from "react";
import { apiPost, apiPatch, apiPut, useApi, errorMessage, ApiClientError } from "@/lib/client/api";
import { adminLabel } from "@/content/copy";
import type { Locale } from "@/content/levels";

export type Row = Record<string, unknown>;
export type Props = { locale: Locale };
export type Field = {
  key: string;
  type?: string;
  choices?: string[];
  source?: string;
  optional?: boolean;
  defaultChecked?: boolean;
  courseFilter?: string;
  sourceKey?: string;
  itemKey?: string;
};
export type Action = {
  label: string;
  path: string;
  fields: Field[];
  method?: "patch" | "put";
  payload?: (values: Row, data: Row) => Row;
};
export type Group = {
  key: string;
  columns: string[];
  create?: Action;
  actions?: (row: Row) => Action[];
};
export const field = (key: string, type = "text", optional = false): Field => ({ key, type, optional });
export const choice = (key: string, ...choices: string[]): Field => ({ key, choices });
export const checks = (key: string, ...choices: string[]): Field => ({ key, type: "checks", choices, optional: true });
export const reference = (key: string, source: string, optional = false): Field => ({ key, source, optional });
export const action = (label: string, path: string, fields: Field[], method?: Action["method"]): Action => ({
  label,
  path,
  fields,
  method,
});
export const group = (key: string, columns: string[], create?: Action, actions?: Group["actions"]): Group => ({
  key,
  columns,
  create,
  actions,
});
export const record = (value: unknown): Row =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Row) : {};
const rows = (value: unknown): Row[] => (Array.isArray(value) ? value.map(record) : []);
const toLocalDateTime = (date: Date) => {
  if (Number.isNaN(date.getTime())) return "";
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
};

function display(value: unknown, locale: Locale): string {
  if (value == null || value === "") return "—";
  if (typeof value === "number") return value.toLocaleString(locale);
  if (typeof value === "boolean") return adminLabel(locale, value ? "yes" : "no");
  if (typeof value === "string") {
    if (/^\d{4}-\d\d-\d\dT/.test(value)) return new Date(value).toLocaleDateString(locale);
    return /^[A-Z_]{3,}$/.test(value) ? adminLabel(locale, value) : value;
  }
  if (Array.isArray(value)) return value.map((item) => display(item, locale)).join(" · ");
  const r = record(value);
  return String(
    r[locale === "fa" ? "titleFa" : "titleEn"] ??
      r[locale === "fa" ? "nameFa" : "nameEn"] ??
      r.name ??
      r.code ??
      r.body ??
      (r.firstName
        ? [r.firstName, r.lastName, r.mobile].filter(Boolean).join(" ")
        : Object.values(r)
            .filter((x) => typeof x === "string" || typeof x === "number")
            .join(" · ")),
  );
}

export function Editor({
  locale,
  command,
  data,
  row = {},
  onSaved,
}: {
  locale: Locale;
  command: Action;
  data: Row;
  row?: Row;
  onSaved: () => void;
}) {
  const t = (key: string) => adminLabel(locale, key);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const requestId = useRef("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const fd = new FormData(event.currentTarget);
    const values: Row = {};
    for (const f of command.fields) {
      const raw = String(fd.get(f.key) ?? "");
      if (f.type === "checks") {
        const picked = new Set(fd.getAll(f.key).map(String));
        values[f.key] = (f.choices ?? []).filter((c) => picked.has(c));
      } else if (f.type === "checkbox") values[f.key] = fd.has(f.key);
      else if (raw || !f.optional || f.key === "meetingUrl")
        values[f.key] = f.type === "number" ? Number(raw) : f.type === "datetime-local" ? new Date(raw).toISOString() : raw;
    }
    setBusy(true);
    setError("");
    try {
      const payload = command.payload?.(values, data) ?? values;
      if (command.label === "recordPayment") payload.idempotencyKey = requestId.current ||= crypto.randomUUID();
      const send = command.method === "put" ? apiPut : command.method === "patch" ? apiPatch : apiPost;
      const result = await send<Row>("admin/" + command.path, payload);
      if (result.token) {
        window.prompt(
          t("reset"),
          location.origin +
            (locale === "fa" ? "" : "/en") +
            "/reset-password?token=" +
            encodeURIComponent(String(result.token)),
        );
      }
      if (result.remaining)
        window.alert(
          t("sessionCount") +
            ": " +
            display(Array.isArray(result.created) ? result.created.length : 0, locale) +
            " · " +
            t("outstanding") +
            ": " +
            display(result.remaining, locale),
        );
      onSaved();
    } catch (e) {
      const keys = e instanceof ApiClientError ? Object.keys(record(e.details)).map(t) : [];
      setError([errorMessage(e, locale), ...keys].join(" · "));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
      {command.fields.map((f) => {
        const raw = String(row[f.key] ?? "");
        const options = f.source
          ? rows(data[f.source]).filter(r=>!f.courseFilter||r.courseId===f.courseFilter).map((r) => [String(r.id), display(r, locale)])
          : f.choices?.map((v) => [v, t(v)]);
        if (f.type === "checks") {
          const stored = f.sourceKey && Array.isArray(row[f.sourceKey]) ? (row[f.sourceKey] as Row[]) : Array.isArray(row[f.key]) ? (row[f.key] as unknown[]) : [];
          const selected = new Set(stored.map((item) => (f.itemKey && item && typeof item === "object" ? String((item as Row)[f.itemKey] ?? "") : String(item))));
          return (
            <fieldset key={f.key} className="min-w-0 text-sm font-medium sm:col-span-2">
              <legend>{t(f.key)}</legend>
              <div className="mt-2 flex flex-wrap gap-4">
                {(f.choices ?? []).map((value) => (
                  <label key={value} className="flex items-center gap-1.5">
                    <input name={f.key} type="checkbox" value={value} className="size-4" defaultChecked={selected.has(value)} />
                    {t(value)}
                  </label>
                ))}
              </div>
            </fieldset>
          );
        }
        const attrs = {
          id: "admin-" + f.key,
          name: f.key,
          required: !f.optional,
          defaultValue: f.type === "date" ? raw.slice(0, 10) : f.type === "datetime-local" && raw.includes("T") ? toLocalDateTime(new Date(raw)) : raw,
          className: "input mt-1",
        };
        return (
          <label htmlFor={"admin-" + f.key} key={f.key} className="min-w-0 text-sm font-medium">
            {f.type === "checkbox" && (
              <input
                id={"admin-" + f.key}
                name={f.key}
                type="checkbox"
                className="me-2 size-4"
                defaultChecked={row[f.key] === undefined ? Boolean(f.defaultChecked) : Boolean(row[f.key])}
              />
            )}
            {t(f.key)}
            {options ? (
              <select {...attrs}>
                <option value="">—</option>
                {options.map(([id, text]) => (
                  <option key={id} value={id}>
                    {text}
                  </option>
                ))}
              </select>
            ) : f.type === "textarea" ? (
              <textarea {...attrs} rows={3} />
            ) : f.type !== "checkbox" ? (
              <input {...attrs} dir="auto" type={f.type} autoComplete={f.type === "password" ? "new-password" : "off"} />
            ) : null}
          </label>
        );
      })}
      {error && (
        <p role="alert" className="text-[var(--bad)] sm:col-span-2">
          {error}
        </p>
      )}
      <div className="sm:col-span-2">
        <button type="submit" className="btn" disabled={busy}>
          {busy ? t("loading") : t(command.label === "edit" ? "save" : command.label)}
        </button>
      </div>
    </form>
  );
}

export function Records({
  locale,
  path,
  groups,
  exportKind,
}: Props & { path: string; groups: Group[]; exportKind?: string }) {
  const t = (key: string) => adminLabel(locale, key);
  const [active, setActive] = useState(0);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState("");
  const [edit, setEdit] = useState<{ command: Action; row?: Row }>();
  const [saved, setSaved] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const server = path === "users" || path === "audit";
  const size = path === "audit" ? 40 : 12;
  const q = useApi<Row>(
    "admin/" +
      path +
      (server
        ? "?page=" + page + "&pageSize=" + size + "&" + (path === "users" ? "q" : "action") + "=" + encodeURIComponent(query)
        : ""),
  );
  const data = q.data ?? {};
  const current = groups[active];
  const list = rows(data[current.key]).filter(
    (r) => server || current.columns.some((c) => display(r[c], locale).toLowerCase().includes(query.toLowerCase())),
  );
  if (sort) list.sort((a, b) => display(a[sort], locale).localeCompare(display(b[sort], locale), locale, { numeric: true }));
  const total = server ? Number(data.total ?? 0) : list.length;
  const visible = server ? list : list.slice((page - 1) * size, page * size);
  function open(command: Action, row?: Row) {
    setSaved(false);
    setEdit({ command, row });
    dialog.current?.showModal();
  }
  return (
    <div className="space-y-5">
      {groups.length > 1 && (
        <div className="flex flex-wrap gap-2">
          {groups.map((g, i) => (
            <button
              type="button"
              className={i === active ? "btn btn-sm" : "btn btn-outline btn-sm"}
              key={g.key}
              aria-pressed={i === active}
              onClick={() => {
                setActive(i);
                setQuery("");
                setPage(1);
                setSort("");
                setSaved(false);
              }}
            >
              {t(g.key)} · {rows(data[g.key]).length.toLocaleString(locale)}
            </button>
          ))}
        </div>
      )}
      {data.totals != null && (
        <dl className="card grid grid-cols-2 gap-4 p-5 md:grid-cols-4">
          {Object.entries(record(data.totals)).map(([key, v]) => (
            <div key={key}>
              <dt className="text-sm muted">{t(key)}</dt>
              <dd className="font-bold tabular-nums">{display(v, locale)}</dd>
            </div>
          ))}
        </dl>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <label className="grow">
          <span className="sr-only">{t("search")}</span>
          <input
            type="search"
            className="input"
            placeholder={t("search") + (path === "audit" ? " · " + t("action") : "")}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
          />
        </label>
        {!server && (
          <label>
            <span className="sr-only">{t("sort")}</span>
            <select
              className="input"
              value={sort}
              onChange={(e) => {
                setSort(e.target.value);
                setPage(1);
              }}
            >
              <option value="">{t("sort")}</option>
              {current.columns.map((c) => (
                <option value={c} key={c}>
                  {t(c)}
                </option>
              ))}
            </select>
          </label>
        )}
        {exportKind && (
          <a href={"/api/v1/admin/export/" + exportKind} className="link" download>
            CSV
          </a>
        )}
        {current.create && (
          <button type="button" className="btn" disabled={q.loading || !!q.error} onClick={() => open(current.create!)}>
            {t(current.create.label)}
          </button>
        )}
      </div>
      {saved && (
        <p role="status" className="text-[var(--ok)]">
          {t("saved")}
        </p>
      )}
      {q.error ? (
        <p role="alert">
          {errorMessage(q.error, locale)}{" "}
          <button type="button" className="link" onClick={q.reload}>
            {t("retry")}
          </button>
        </p>
      ) : q.loading ? (
        <p role="status" className="card p-6 motion-safe:animate-pulse">
          {t("loading")}
        </p>
      ) : !visible.length ? (
        <p className="card p-8 text-center muted">{t("empty")}</p>
      ) : (
        <div className="card overflow-hidden">
          <table className="admin-table w-full text-start text-sm">
            <thead>
              <tr>
                {current.columns.map((key) => (
                  <th key={key}>{t(key)}</th>
                ))}
                {current.actions && <th>{t("action")}</th>}
              </tr>
            </thead>
            <tbody>
              {visible.map((row, i) => (
                <tr key={String(row.id ?? i)}>
                  {current.columns.map((key) => (
                    <td key={key} data-label={t(key)}>
                      <bdi>{display(row[key], locale)}</bdi>
                    </td>
                  ))}
                  {current.actions && (
                    <td>
                      <div className="flex flex-wrap gap-x-3">
                        {current.actions(row).map((a) => (
                          <button
                            type="button"
                            key={a.label}
                            className="link min-h-10"
                            onClick={() => open(a, row)}
                          >
                            {t(a.label)}
                          </button>
                        ))}
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {total > size && (
        <div className="flex items-center justify-center gap-4">
          <button type="button" className="btn btn-outline" disabled={page === 1} onClick={() => setPage(page - 1)}>
            {t("previous")}
          </button>
          {page.toLocaleString(locale)} / {Math.ceil(total / size).toLocaleString(locale)}
          <button
            type="button"
            className="btn btn-outline"
            disabled={page * size >= total}
            onClick={() => setPage(page + 1)}
          >
            {t("next")}
          </button>
        </div>
      )}
      <dialog
        ref={dialog}
        onClose={() => setEdit(undefined)}
        className="admin-dialog m-auto w-[min(92vw,40rem)] rounded-xl p-6 backdrop:bg-black/50"
        aria-labelledby="editor-heading"
      >
        {edit && (
          <>
            <div className="mb-5 flex items-center justify-between">
              <h2 id="editor-heading" className="text-xl font-bold">
                {t(edit.command.label)} · {t(current.key)}
              </h2>
              <button type="button" className="link min-h-11" onClick={() => dialog.current?.close()}>
                {t("close")}
              </button>
            </div>
            {edit.row && (
              <p className="mb-4 muted">
                {current.columns
                  .slice(0, 2)
                  .map((key) => display(edit.row?.[key], locale))
                  .join(" · ")}
              </p>
            )}
            <Editor
              locale={locale}
              command={edit.command}
              row={edit.command.label === "edit" ? edit.row : undefined}
              data={data}
              onSaved={() => {
                dialog.current?.close();
                setSaved(true);
                q.reload();
              }}
            />
          </>
        )}
      </dialog>
    </div>
  );
}
