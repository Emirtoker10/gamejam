import type { Metadata } from "next";
import { TokenForm } from "@/components/client/auth";
import { one, type Search } from "@/components/ui";

export const metadata: Metadata = { title: "Parolanı belirle", referrer: "no-referrer" };
export default async function Page({ searchParams }: { searchParams: Search }) {
  return <main id="icerik"><div className="wrap narrow stack"><h1>Parolanı belirle</h1><div className="card"><TokenForm mode="password" next={one((await searchParams).devam)} /></div></div></main>;
}
