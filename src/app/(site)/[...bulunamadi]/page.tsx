import { notFound } from "next/navigation";
// Eşleşmeyen her adres site yerleşimi içinde 404 olur; üst menü ve alt bilgi tek kez çizilir.
export default function Page() { notFound(); }
