import { CommandForm, Field } from "@/components/client/form";
import { Action, PageHead } from "@/components/ui";
import { adminPage } from "@/lib/guard";
import { facultyList } from "@/modules/identity/queries";

export const metadata = { title: "Fakülte ve bölümler" };
export default async function Page() {
  await adminPage(); const list = await facultyList();
  return <div className="stack loose"><PageHead title="Fakülte ve bölümler">Başvuru formundaki seçenekler. Gizlenen bölüm geçmiş başvurularda kalır.</PageHead>
    <CommandForm command="lists.saveFaculty" submit="Fakülte ekle" inline reset><Field name="name" label="Yeni fakülte ya da yüksekokul" required /></CommandForm>
    {list.map((f) => <details key={f.id} className="card"><summary>{f.name} <span className="soft">({f.departments.length})</span></summary><div className="stack"><ul className="list">{f.departments.map((d) => <li key={d.id} className="row between"><span className={d.isActive ? "" : "soft"}>{d.name}{!d.isActive && " (gizli)"}</span><Action command="lists.toggleDepartment" values={{ departmentId: d.id }}>{d.isActive ? "Gizle" : "Göster"}</Action></li>)}</ul><CommandForm command="lists.saveDepartment" values={{ facultyId: f.id }} submit="Bölüm ekle" inline reset variant="ghost"><Field name="name" label="Yeni bölüm" required /></CommandForm></div></details>)}</div>;
}
