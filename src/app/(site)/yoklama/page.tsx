import type { Metadata } from "next";
import { CheckIn } from "@/components/client/widgets";
export const metadata: Metadata = { title: "Yoklama", referrer: "no-referrer" };
export default function Page() { return <main id="icerik"><div className="wrap narrow stack"><h1>Yoklama</h1><CheckIn /></div></main>; }
