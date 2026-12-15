import "server-only";

export type ContributionDay = { date: string; count: number };
export type ContributionCalendar = {
  totalContributions: number;
  weeks: ContributionDay[][];
};

export type GithubStats = {
  username: string;
  publicRepos: number;
  followers: number;
  totalStars: number;
  topLanguages: string[];
  // null when GITHUB_TOKEN isn't set or the GraphQL call fails; the other stats still work.
  contributions: ContributionCalendar | null;
};

export type GithubRepository = {
  id: number;
  name: string;
  description: string | null;
  htmlUrl: string;
  homepage: string | null;
  language: string | null;
  topics: string[];
  stars: number;
  forks: number;
  updatedAt: string;
  archived: boolean;
};

type GithubRepo = { stargazers_count?: number; language?: string | null; fork?: boolean };
type GithubUser = { public_repos?: number; followers?: number };

// Leaves out forks and the portfolio's own repo. Cached 6h, fails quietly.
export async function getGithubRepositories(
  githubUrl: string | undefined | null,
): Promise<{ username: string; repositories: GithubRepository[] } | null> {
  if (!githubUrl) return null;
  const username = extractUsername(githubUrl);
  if (!username) return null;

  try {
    const response = await fetch(
      `https://api.github.com/users/${username}/repos?per_page=100&sort=updated&type=owner`,
      { headers: { Accept: "application/vnd.github+json" }, next: { revalidate: 21600 }, signal: AbortSignal.timeout(5000) },
    );
    if (!response.ok) return null;
    const repos = (await response.json()) as Array<{
      id: number;
      name: string;
      description: string | null;
      html_url: string;
      homepage: string | null;
      language: string | null;
      topics?: string[];
      stargazers_count: number;
      forks_count: number;
      updated_at: string;
      fork: boolean;
      archived: boolean;
    }>;
    if (!Array.isArray(repos)) return null;

    return {
      username,
      repositories: repos
        .filter((repo) => !repo.fork && repo.name.toLowerCase() !== username.toLowerCase())
        .map((repo) => ({
          id: repo.id,
          name: repo.name,
          description: repo.description,
          htmlUrl: repo.html_url,
          homepage: repo.homepage || null,
          language: repo.language,
          topics: repo.topics ?? [],
          stars: repo.stargazers_count ?? 0,
          forks: repo.forks_count ?? 0,
          updatedAt: repo.updated_at,
          archived: repo.archived,
        })),
    };
  } catch {
    return null;
  }
}

export type RepoLanguage = { name: string; percent: number | null };

async function fetchLanguages(url: string, token?: string): Promise<Response> {
  const headers: Record<string, string> = { Accept: "application/vnd.github+json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  return fetch(url, { headers, next: { revalidate: 21600 }, signal: AbortSignal.timeout(5000) });
}

// Cached 6h for every visitor. Uses GITHUB_TOKEN when set, and falls back to no token if it's missing or bad.
export async function getRepoLanguages(owner: string, repo: string): Promise<RepoLanguage[]> {
  const url = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/languages`;
  const token = process.env.GITHUB_TOKEN;

  try {
    let response = await fetchLanguages(url, token);
    if (!response.ok && token && (response.status === 401 || response.status === 403)) {
      response = await fetchLanguages(url);
    }
    if (!response.ok) return [];

    const bytesByLanguage = (await response.json()) as Record<string, number>;
    const totalBytes = Object.values(bytesByLanguage).reduce((total, bytes) => total + bytes, 0);
    return Object.entries(bytesByLanguage)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([name, bytes]) => ({ name, percent: totalBytes > 0 ? Math.round((bytes / totalBytes) * 100) : null }));
  } catch {
    return [];
  }
}

// null if the URL isn't a github.com profile.
export function extractUsername(githubUrl: string): string | null {
  try {
    const u = new URL(githubUrl);
    if (u.hostname.replace(/^www\./, "").toLowerCase() !== "github.com") return null;
    const segment = u.pathname.split("/").filter(Boolean)[0];
    return segment || null;
  } catch {
    return null;
  }
}

// The contribution calendar only exists in GraphQL, which needs a token. null on any failure.
async function getGithubContributions(username: string): Promise<ContributionCalendar | null> {
  const token = process.env.GITHUB_TOKEN;
  if (!token) return null;

  try {
    const res = await fetch("https://api.github.com/graphql", {
      signal: AbortSignal.timeout(5000),
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        query: `query($login: String!) {
          user(login: $login) {
            contributionsCollection {
              contributionCalendar {
                totalContributions
                weeks {
                  contributionDays {
                    date
                    contributionCount
                  }
                }
              }
            }
          }
        }`,
        variables: { login: username },
      }),
      next: { revalidate: 21600 },
    });
    if (!res.ok) return null;

    const json = await res.json();
    const calendar = json?.data?.user?.contributionsCollection?.contributionCalendar;
    if (!calendar?.weeks) return null;

    return {
      totalContributions: calendar.totalContributions ?? 0,
      weeks: calendar.weeks.map(
        (w: { contributionDays: { date: string; contributionCount: number }[] }) =>
          w.contributionDays.map((d) => ({ date: d.date, count: d.contributionCount }))
      ),
    };
  } catch {
    return null;
  }
}

// Built from the REST API so it matches our theme. Cached 6h to stay under the rate limit; null on any failure.
export async function getGithubStats(githubUrl: string | undefined | null): Promise<GithubStats | null> {
  if (!githubUrl) return null;
  const username = extractUsername(githubUrl);
  if (!username) return null;

  try {
    const headers = { Accept: "application/vnd.github+json" };
    const [userRes, reposRes, contributions] = await Promise.all([
      fetch(`https://api.github.com/users/${username}`, { headers, next: { revalidate: 21600 }, signal: AbortSignal.timeout(5000) }),
      fetch(`https://api.github.com/users/${username}/repos?per_page=100&sort=updated`, {
        signal: AbortSignal.timeout(5000),
        headers,
        next: { revalidate: 21600 },
      }),
      getGithubContributions(username),
    ]);
    if (!userRes.ok || !reposRes.ok) return null;

    const user = (await userRes.json()) as GithubUser;
    const repos = (await reposRes.json()) as GithubRepo[];
    if (!Array.isArray(repos)) return null;

    const ownRepos = repos.filter((r) => !r.fork);
    const totalStars = ownRepos.reduce((sum, r) => sum + (r.stargazers_count ?? 0), 0);

    const languageCounts = new Map<string, number>();
    for (const r of ownRepos) {
      if (r.language) languageCounts.set(r.language, (languageCounts.get(r.language) ?? 0) + 1);
    }
    const topLanguages = [...languageCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([lang]) => lang);

    return {
      username,
      publicRepos: user.public_repos ?? ownRepos.length,
      followers: user.followers ?? 0,
      totalStars,
      topLanguages,
      contributions,
    };
  } catch {
    return null;
  }
}
