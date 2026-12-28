import { nudge } from "@/lib/background";
import { Footer, Header } from "@/components/ui/Chrome";
export default function SiteLayout({ children }: { children: React.ReactNode }) { nudge(); return <><Header />{children}<Footer /></>; }
