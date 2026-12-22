import type { GithubData } from "@/db/schema";
import { env } from "./env";

type Result = { status: "ok"; data: GithubData } | { status: "not_found" | "unavailable"; data: null };

export function githubLogin(value: string | undefined) {
  const m = value?.trim().match(/^(?:https?:\/\/(?:www\.)?github\.com\/)?@?([a-z\d](?:[a-z\d-]{0,38}))\/?$/i);
  return m?.[1] ?? null;
}

/** Kesinti, zaman aşımı ya da kota dolması hata fırlatmaz; "unavailable" olarak kaydedilir ve değerlendirme sürer. */
export async function fetchGithub(login: string): Promise<Result> {
  const get = (path: string) => fetch(`${env.GITHUB_API}${path}`, {
    headers: { accept: "application/vnd.github+json", "user-agent": "ilmek-app", ...(env.GITHUB_TOKEN ? { authorization: `Bearer ${env.GITHUB_TOKEN}` } : {}) },
    signal: AbortSignal.timeout(6000),
  });
  try {
    const [user, repos] = await Promise.all([get(`/users/${login}`), get(`/users/${login}/repos?sort=pushed&per_page=8`)]);
    if (user.status === 404) return { status: "not_found", data: null };
    if (!user.ok || !repos.ok) return { status: "unavailable", data: null };
    const u = await user.json() as { login: string; public_repos: number; followers: number; created_at: string };
    const r = await repos.json() as { name: string; language: string | null; stargazers_count: number; pushed_at: string; html_url: string }[];
    return { status: "ok", data: {
      login: u.login, publicRepos: u.public_repos, followers: u.followers, since: u.created_at,
      repos: r.map((x) => ({ name: x.name, language: x.language, stars: x.stargazers_count, pushedAt: x.pushed_at, url: x.html_url })),
    } };
  } catch {
    return { status: "unavailable", data: null };
  }
}
