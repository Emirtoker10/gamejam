export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.WORKER_INLINE !== "1") return;
  const { tick } = await import("@/modules/system/tasks");
  setInterval(() => void tick(), 3000);
}
