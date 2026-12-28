"use client";
import { useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useId, useRef, useState, type ReactNode } from "react";

type Errors = Record<string, string>;
const FormCtx = createContext<{ errors: Errors; pending: boolean }>({ errors: {}, pending: false });

export function toast(message: string, bad = false) { window.dispatchEvent(new CustomEvent("ilmek:toast", { detail: { message, bad } })); }
export function Toaster() {
  const [items, set] = useState<{ id: number; message: string; bad: boolean }[]>([]);
  useEffect(() => {
    const on = (e: Event) => {
      const id = Math.random();
      set((x) => [...x.slice(-2), { id, ...(e as CustomEvent).detail }]);
      setTimeout(() => set((x) => x.filter((i) => i.id !== id)), 6000);
    };
    window.addEventListener("ilmek:toast", on);
    return () => window.removeEventListener("ilmek:toast", on);
  }, []);
  return <div className="toasts" role="status" aria-live="polite">{items.map((i) => <div key={i.id} className={`toast${i.bad ? " bad" : ""}`}>{i.message}</div>)}</div>;
}

type Reply = { status: number; data: { error?: string; fields?: Errors; message?: string; redirect?: string } };
/** XHR: fetch yükleme ilerlemesi vermez; dosyalı gönderimde yüzde gösterilir. */
export function send(command: string, body: FormData, onProgress?: (p: number) => void) {
  return new Promise<Reply>((ok) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `/api/v1/${command.replace(".", "/")}`);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(Math.round((e.loaded / e.total) * 100));
    xhr.onload = () => { try { ok({ status: xhr.status, data: JSON.parse(xhr.responseText) }); } catch { ok({ status: xhr.status, data: { error: xhr.status === 413 ? "Dosya bu site için çok büyük." : "Sunucu yanıtı okunamadı." } }); } };
    xhr.onerror = () => ok({ status: 0, data: { error: "Bağlantı kurulamadı. İnternetinizi kontrol edip tekrar deneyin." } });
    xhr.send(body);
  });
}

/**
 * Alan adları yapıyı belirler: `config.attendance.minRate` iç içe nesneye, `users[]` diziye dönüşür ve JSON olarak gönderilir.
 */
function collect(form: HTMLFormElement) {
  const out = new FormData(), nested: Record<string, unknown> = {};
  const put = (path: string[], value: unknown) => {
    let node = nested as Record<string, unknown>;
    path.slice(0, -1).forEach((k) => (node = (node[k] ??= {}) as Record<string, unknown>));
    const last = path.at(-1)!;
    if (last.endsWith("[]")) ((node[last.slice(0, -2)] ??= []) as unknown[]).push(value); else node[last] = value;
  };
  for (const el of Array.from(form.elements) as HTMLInputElement[]) {
    if (!el.name || el.disabled || (el.type === "radio" && !el.checked)) continue;
    if (el.name.endsWith("[]") && !el.name.includes(".")) { nested[el.name.slice(0, -2)] ??= []; if (el.type !== "checkbox" || el.checked) put([el.name], el.value); }
    else if (el.name.includes(".")) {
      if (el.type === "checkbox" && !el.name.startsWith("config.")) { if (el.checked) put(el.name.split("."), "on"); }
      else put(el.name.split("."), el.dataset.json !== undefined ? JSON.parse(el.value) : el.type === "checkbox" ? el.checked : el.name.startsWith("config.") && el.type === "number" ? Number(el.value) : el.value);
    } else if (el.type === "checkbox") { if (el.checked) out.append(el.name, "on"); }
    else if (el.type === "file") { if (el.files?.[0]) out.append(el.name, el.files[0]); }
    else out.append(el.name, el.value);
  }
  for (const [k, v] of Object.entries(nested)) out.append(k, JSON.stringify(v));
  return out;
}

type FormProps = {
  command: string; values?: Record<string, string | null | undefined>; submit?: string; children?: ReactNode; confirm?: string; variant?: "primary" | "ghost" | "danger" | "";
  reset?: boolean; inline?: boolean; small?: boolean; extra?: ReactNode; className?: string; label?: string;
};
export function CommandForm({ command, values = {}, submit = "Kaydet", children, confirm, variant = "primary", reset, inline, small, extra, className = "", label }: FormProps) {
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null), dialog = useRef<HTMLDialogElement>(null);
  const [state, set] = useState<{ errors: Errors; error: string; pending: boolean; progress: number | null }>({ errors: {}, error: "", pending: false, progress: null });
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  // Odak, hata alanları ekrana işlendikten sonra ilk hataya gider.
  useEffect(() => { if (state.error) form.current?.querySelector<HTMLElement>('[aria-invalid="true"], [role="alert"]')?.focus(); }, [state.error, state.errors]);

  async function go() {
    if (state.pending) return;
    const body = collect(form.current!), hasFile = [...body.values()].some((v) => v instanceof File);
    set({ errors: {}, error: "", pending: true, progress: hasFile ? 0 : null });
    const { status, data } = await send(command, body, hasFile ? (progress) => set((s) => ({ ...s, progress })) : undefined);
    if (status === 200) {
      set({ errors: {}, error: "", pending: false, progress: null });
      if (data.message) toast(data.message);
      if (reset) form.current?.reset();
      if (data.redirect) router.push(data.redirect);
      router.refresh();
      return;
    }
    if (status === 401 && !command.startsWith("auth.")) { router.push(`/giris?devam=${encodeURIComponent(location.pathname)}`); return; }
    set({ errors: data.fields ?? {}, error: data.error ?? "İşlem tamamlanamadı.", pending: false, progress: null });
    if (!children) toast(data.error ?? "İşlem tamamlanamadı.", true);
  }
  return (
    <FormCtx.Provider value={{ errors: state.errors, pending: state.pending }}>
      <form ref={form} method="post" action={`/api/v1/${command.replace(".", "/")}`} encType="multipart/form-data" className={`form ${inline || !children ? "inline" : ""} ${className}`} data-ready={ready || undefined} aria-label={label} noValidate
        onSubmit={(e) => { e.preventDefault(); if (confirm) dialog.current?.showModal(); else void go(); }}>
        {Object.entries(values).map(([k, v]) => <input key={k} type="hidden" name={k} value={v ?? ""} />)}
        {children}
        {state.error && children && <p className="note bad" role="alert" tabIndex={-1} style={{ flexBasis: "100%" }}>{state.error}</p>}
        {state.progress !== null && <label className="small">Yükleniyor… %{state.progress}<progress max={100} value={state.progress} /></label>}
        <div className="row"><button className={`btn ${variant} ${small ? "sm" : ""}`} disabled={state.pending} aria-busy={state.pending}>{state.pending ? "Bekleyin…" : submit}</button>{extra}</div>
      </form>
      {confirm && <dialog ref={dialog} aria-label="Onay">
        <div className="stack"><p>{confirm}</p>
          <div className="row"><button type="button" className={`btn ${variant || "primary"}`} onClick={() => { dialog.current?.close(); void go(); }}>{submit}</button><button type="button" className="btn ghost" onClick={() => dialog.current?.close()}>Vazgeç</button></div>
        </div>
      </dialog>}
    </FormCtx.Provider>
  );
}

const useError = (name: string) => { const { errors } = useContext(FormCtx); return errors[name] ?? errors[name.replace(/^(config|values)\./, "").replace(/\[\]$/, "")]; };
type Base = { name: string; label: string; hint?: ReactNode; required?: boolean };
function Wrap({ id, label, hint, required, error, children }: Omit<Base, "name"> & { id: string; error?: string; children: ReactNode }) {
  return <div className="field"><label htmlFor={id}>{label}{required && <span className="req" aria-hidden> *</span>}</label>{hint && <span className="hint" id={`${id}-h`}>{hint}</span>}{children}{error && <span className="err" id={`${id}-e`}>{error}</span>}</div>;
}
const aria = (id: string, hint: unknown, error?: string, required?: boolean) => ({ id, "aria-invalid": error ? true : undefined, "aria-required": required || undefined, "aria-describedby": [hint && `${id}-h`, error && `${id}-e`].filter(Boolean).join(" ") || undefined });

export function Field({ name, label, hint, required, ...rest }: Base & Omit<React.InputHTMLAttributes<HTMLInputElement>, "name">) {
  const id = useId(), error = useError(name);
  return <Wrap {...{ id, label, hint, required, error }}><input name={name} {...aria(id, hint, error, required)} {...rest} /></Wrap>;
}
export function Area({ name, label, hint, required, ...rest }: Base & Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, "name">) {
  const id = useId(), error = useError(name);
  return <Wrap {...{ id, label, hint, required, error }}><textarea name={name} {...aria(id, hint, error, required)} {...rest} /></Wrap>;
}
export function Select({ name, label, hint, required, options, empty, ...rest }: Base & { options: (readonly [string, string])[]; empty?: string } & Omit<React.SelectHTMLAttributes<HTMLSelectElement>, "name">) {
  const id = useId(), error = useError(name);
  return <Wrap {...{ id, label, hint, required, error }}><select name={name} {...aria(id, hint, error, required)} {...rest}>{empty !== undefined && <option value="">{empty}</option>}{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Wrap>;
}
export function Check({ name, label, value, defaultChecked }: { name: string; label: ReactNode; value?: string; defaultChecked?: boolean }) {
  const error = useError(name);
  return <div><label className="check"><input type="checkbox" name={name} value={value} defaultChecked={defaultChecked} aria-invalid={error ? true : undefined} /><span>{label}</span></label>{error && <span className="small" style={{ color: "var(--bad)", fontWeight: 600 }}>{error}</span>}</div>;
}
export function Checks({ name, legend, options, selected = [] }: { name: string; legend: string; options: (readonly [string, string])[]; selected?: string[] }) {
  return <fieldset><legend className="legend">{legend}</legend>{options.length ? <div className="checks">{options.map(([v, l]) => <Check key={v} name={`${name}[]`} value={v} label={l} defaultChecked={selected.includes(v)} />)}</div> : <p className="soft small">Seçilebilecek kişi yok.</p>}</fieldset>;
}
export function Scores({ criteria, initial, disabled }: { criteria: { id: string; name: string; hint: string; weight: number; minScore: number; maxScore: number }[]; initial: Record<string, number>; disabled?: boolean }) {
  const [v, set] = useState<Record<string, number | undefined>>(initial);
  return <div className="scores">{criteria.map((c) => (
    <label key={c.id} className="score"><span><span className="strong">{c.name}</span> <span className="soft small">%{c.weight}{c.hint && `, ${c.hint}`}</span></span><output className="display num">{v[c.id] ?? "–"}<span className="soft">/{c.maxScore}</span></output>
      <input type="range" name={v[c.id] === undefined ? undefined : `scores.${c.id}`} min={c.minScore} max={c.maxScore} value={v[c.id] ?? c.minScore} disabled={disabled} aria-valuetext={v[c.id] === undefined ? "Puan verilmedi" : String(v[c.id])}
        onChange={(e) => set({ ...v, [c.id]: Number(e.target.value) })} onPointerUp={(e) => set((x) => ({ ...x, [c.id]: x[c.id] ?? Number(e.currentTarget.value) }))} /></label>))}</div>;
}

type Column = { key: string; label: string; type?: "text" | "number" | "select" | "check"; options?: (readonly [string, string])[]; wide?: boolean };
type Row = Record<string, string | number | boolean | null>;
/** Satır ekle/çıkar/sırala düzenleyicisi (ölçütler, yaratıcı girdiler, sayfa bölümleri). Değeri tek JSON alanında taşır. */
export function Rows({ name, columns, initial, blank, sum, fixed }: { name: string; columns: Column[]; initial: Row[]; blank?: Row; sum?: string; fixed?: boolean }) {
  const [rows, set] = useState(initial);
  const edit = (i: number, k: string, v: Row[string]) => set(rows.map((r, n) => (n === i ? { ...r, [k]: v } : r)));
  const move = (i: number, d: number) => { const a = [...rows], [x] = a.splice(i, 1); a.splice(i + d, 0, x!); set(a); };
  const total = sum ? rows.reduce((s, r) => s + Number(r[sum] ?? 0), 0) : 0, error = useError(name);
  return (
    <div className="editor"><input type="hidden" name={name} data-json value={JSON.stringify(rows)} />
      {rows.map((r, i) => <div className="r" key={i}>
        {columns.map((c) => c.type === "check" ? <label key={c.key} className="check"><input type="checkbox" checked={Boolean(r[c.key])} onChange={(e) => edit(i, c.key, e.target.checked)} />{c.label || String(r.label)}</label> :
          <label key={c.key} className={c.wide ? "w" : ""}>{c.label}{c.type === "select" ? <select value={String(r[c.key])} onChange={(e) => edit(i, c.key, e.target.value)}>{c.options!.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select> :
            <input type={c.type ?? "text"} value={String(r[c.key] ?? "")} onChange={(e) => edit(i, c.key, c.type === "number" ? Number(e.target.value) : e.target.value)} />}</label>)}
        <div className="row" style={{ gap: ".3rem", flexWrap: "nowrap" }}>
          <button type="button" className="btn ghost sm" disabled={!i} onClick={() => move(i, -1)} aria-label={`${i + 1}. satırı yukarı al`}>↑</button><button type="button" className="btn ghost sm" disabled={i === rows.length - 1} onClick={() => move(i, 1)} aria-label={`${i + 1}. satırı aşağı al`}>↓</button>
          {!fixed && <button type="button" className="btn danger sm" onClick={() => set(rows.filter((_, n) => n !== i))} aria-label={`${i + 1}. satırı sil`}>Sil</button>}
        </div></div>)}
      {error && <p className="note bad">{error}</p>}
      <div className="row between">{blank && !fixed ? <button type="button" className="btn ghost sm" onClick={() => set([...rows, blank])}>Satır ekle</button> : <span />}{sum && <span className={`badge ${total === 100 ? "good" : "bad"}`}>Toplam ağırlık: {total} / 100</span>}</div>
    </div>
  );
}
