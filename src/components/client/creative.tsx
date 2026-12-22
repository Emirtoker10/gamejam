"use client";
import { useState } from "react";
import { makeMotif } from "@/modules/teams/motif";
import { Field } from "./form";

type F = { key: string; label: string; type: "word" | "color" | "sentence"; count: number };
/** Girdiler yazıldıkça ilmek deseni canlı değişir. */
export function CreativeFields({ fields, initial, ground }: { fields: F[]; initial: Record<string, string[]>; ground: string }) {
  const palette = ["#b3262e", "#ece7db", "#e2a32b", "#3f7f74", "#7a4a9b"];
  const [v, set] = useState<Record<string, string[]>>(() => Object.fromEntries(fields.map((f, k) => [f.key, Array.from({ length: f.count }, (_, i) => initial[f.key]?.[i] ?? (f.type === "color" ? palette[(i + k) % palette.length]! : ""))])));
  const edit = (k: string, i: number, value: string) => set((x) => ({ ...x, [k]: x[k]!.map((o, n) => (n === i ? value : o)) }));
  const colors = fields.filter((f) => f.type === "color").flatMap((f) => v[f.key]!), motif = makeMotif(Object.values(v).flat().join("|"), colors, ground);
  return <div className="split">
    <div className="stack">{fields.map((f) => <div key={f.key} className={f.type === "sentence" ? "" : "form cols"} style={f.type === "sentence" ? undefined : { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(9rem, 1fr))" }}>
      {v[f.key]!.map((value, i) => <Field key={i} name={`values.${f.key}[]`} label={f.count > 1 ? `${i + 1}. ${f.label.toLocaleLowerCase("tr")}` : f.label} type={f.type === "color" ? "color" : "text"} maxLength={f.type === "word" ? 40 : 300} value={value} onChange={(e) => edit(f.key, i, e.target.value)} required />)}</div>)}</div>
    <figure className="stack tight" style={{ justifyItems: "center" }}>
      <svg viewBox={`0 0 ${motif.size} ${motif.size}`} shapeRendering="crispEdges" style={{ width: "min(17rem, 100%)", borderRadius: 6 }} role="img" aria-label="Girdilerinizden dokunan motif"><rect width={motif.size} height={motif.size} fill={ground} />{motif.cells.map((c, i) => c ? <rect key={i} x={i % motif.size} y={Math.floor(i / motif.size)} width={1.02} height={1.02} fill={motif.palette[c]} /> : null)}</svg>
      <figcaption className="soft small">Senin ilmeğin. Takım kurulunca üyelerin girdileri tek motifte birleşir.</figcaption></figure>
  </div>;
}
