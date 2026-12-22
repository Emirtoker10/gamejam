import type { ReactNode } from "react";
import { SideNav, type NavItem } from "@/components/client/widgets";
export const Shell = ({ items, label, children }: { items: NavItem[]; label: string; children: ReactNode }) => <div className="wrap shell" style={{ paddingTop: "1.5rem", flex: 1 }}><SideNav items={items} label={label} /><main id="icerik" style={{ paddingTop: 0 }}>{children}</main></div>;
