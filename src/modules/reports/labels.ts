/** Durum kodlarının ekrandaki ve raporlardaki Türkçe karşılıkları */
export const LABELS: Record<string, string> = {
  submitted: "Bekliyor", accepted: "Asil", reserve: "Yedek", rejected: "Ret", withdrawn: "Geri çekildi", programmer: "Programcı", designer: "Tasarımcı",
  pending: "Bekliyor", verified: "Doğrulandı", approved: "Onaylandı", paid: "Ödendi", present: "Katıldı", late: "Geç", excused: "Mazeretli", absent: "Devamsız",
  declined: "Reddetti", expired: "Süresi doldu", draft: "Taslak", published: "Yayında", todo: "Yapılacak", doing: "Sürüyor", done: "Bitti", open: "Açık", assigned: "Üstlenildi", resolved: "Çözüldü",
  queued: "Sırada", sending: "Gönderiliyor", sent: "Gönderildi", failed: "Başarısız", archived: "Arşiv", instructor: "Eğitmen", assistant: "Yardımcı eğitmen",
};
export const label = (v: string | null | undefined) => (v ? LABELS[v] ?? v : "—");
