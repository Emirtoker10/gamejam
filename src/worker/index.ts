import "../../scripts/env";
import { pool } from "@/db/client";
import { tick } from "@/modules/system/tasks";

/** Ayrı süreç: e-posta, GitHub, arşiv açma ve zamanlanmış işler web isteklerini bekletmez. */
console.log("İşleyici çalışıyor.");
const timer = setInterval(() => void tick(), 3000);
void tick();
for (const signal of ["SIGINT", "SIGTERM"] as const) process.on(signal, () => { clearInterval(timer); void pool.end().then(() => process.exit(0)); });
