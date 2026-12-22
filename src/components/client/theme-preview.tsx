"use client";
import { useState } from "react";
import { contrast } from "@/modules/events/color";
import { makeMotif } from "@/modules/teams/motif";
import { Motif } from "../event/Motif";
import { themeVars } from "../event/theme";
import { Field, Select } from "./form";

/** Renkler seçilirken gerçek bileşenlerle ön izlenir; yetersiz karşıtlık kaydetmeden önce söylenir. */
export function ThemePreview({ name, initial, fonts }: { name: string; initial: { ground: string; accent: string; thread: string; font: string }; fonts: [string, string][] }) {
  const [v, set] = useState(initial), ratio = contrast(v.ground, v.thread);
  const on = (k: keyof typeof v) => ({ name: k, value: v[k], onChange: (e: { target: { value: string } }) => set({ ...v, [k]: e.target.value }) });
  return <div className="split"><div className="form"><div className="cols"><Field label="Zemin" type="color" {...on("ground")} /><Field label="Vurgu" type="color" {...on("accent")} /><Field label="İplik (yazı)" type="color" {...on("thread")} /></div><Select label="Başlık yazı tipi" options={fonts} {...on("font")} />
    <p className={`note ${ratio >= 4.5 ? "good" : "bad"}`} role="status">Yazı karşıtlığı {ratio.toFixed(1)}. {ratio >= 4.5 ? "Okunaklı." : "En az 4,5 olmalı; zemin ve iplik renklerini uzaklaştırın."}</p></div>
    <div className="themed stack" style={{ ...themeVars(v), padding: "1.25rem", borderRadius: 10 }} data-font={v.font}><p className="display" style={{ fontSize: "2.6rem" }}>{name}</p><Motif motif={makeMotif(name, [v.accent, v.thread], v.ground)} /><span className="btn primary" style={{ justifySelf: "start" }}>Başvur</span></div></div>;
}
