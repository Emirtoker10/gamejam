"use client";
import { useState } from "react";
import { makeSprite } from "@/modules/teams/sprite";
import { Field } from "./form";

type F = { key: string; label: string; type: "word" | "color" | "sentence"; count: number };
/** Girdiler yazıldıkça karakter canlı değişir. */
export function CreativeFields({ fields, initial, ground }: { fields: F[]; initial: Record<string, string[]>; ground: string }) {
  const palette = ["#f4a62a", "#fff3df", "#e4483b", "#4fb0b3", "#7a4a9b"];
  const [v, set] = useState<Record<string, string[]>>(() => Object.fromEntries(fields.map((f, k) => [f.key, Array.from({ length: f.count }, (_, i) => initial[f.key]?.[i] ?? (f.type === "color" ? palette[(i + k) % palette.length]! : ""))])));
  const edit = (k: string, i: number, value: string) => set((x) => ({ ...x, [k]: x[k]!.map((o, n) => (n === i ? value : o)) }));
  const colors = fields.filter((f) => f.type === "color").flatMap((f) => v[f.key]!), sprite = makeSprite(Object.values(v).flat().join("|"), colors, ground);
  return <div className="split">
    <div className="stack">{fields.map((f) => <div key={f.key} className={f.type === "sentence" ? "" : "form cols"} style={f.type === "sentence" ? undefined : { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(9rem, 1fr))" }}>
      {v[f.key]!.map((value, i) => <Field key={i} name={`values.${f.key}[]`} label={f.count > 1 ? `${i + 1}. ${f.label.toLocaleLowerCase("tr")}` : f.label} type={f.type === "color" ? "color" : "text"} maxLength={f.type === "word" ? 40 : 300} value={value} onChange={(e) => edit(f.key, i, e.target.value)} required />)}</div>)}</div>
    <figure className="stack tight" style={{ justifyItems: "center" }}>
      <svg viewBox={`0 0 ${sprite.size} ${sprite.size}`} shapeRendering="crispEdges" style={{ width: "min(17rem, 100%)", borderRadius: 6 }} role="img" aria-label="Girdilerinizden doğan karakter"><rect width={sprite.size} height={sprite.size} fill={ground} />{sprite.cells.map((c, i) => c ? <rect key={i} x={i % sprite.size} y={Math.floor(i / sprite.size)} width={1.02} height={1.02} fill={sprite.palette[c]} /> : null)}</svg>
      <figcaption className="soft small">Senin karakterin. Takım kurulunca üyelerin girdileri tek karakterde birleşir.</figcaption></figure>
  </div>;
}
