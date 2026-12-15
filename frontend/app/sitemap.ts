import type { MetadataRoute } from "next";
import { getProjects, getResearch } from "@/lib/data";
import { SITE_URL } from "@/lib/seo";
import { articles } from "@/lib/writing";
import { evaluationReport } from "@/lib/evaluation-report";

// Same hourly refresh as the homepage, so new projects show up without a redeploy.
export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [projects, papers] = await Promise.all([getProjects(), getResearch()]);

  // Dates are ISO text, so a plain sort puts the newest last; missing ones are skipped.
  const newest = (dates: (string | undefined)[]) => dates.filter((date): date is string => Boolean(date)).sort().at(-1);
  const projectsChanged = newest(projects.map((p) => p.updatedAt));
  const papersChanged = newest(papers.map((paper) => paper.updatedAt));
  const articlesChanged = newest(articles.map((article) => article.updated));

  return [
    // A page built from several lists takes the newest date. Services and Privacy get none; a guess is worse than nothing.
    { url: SITE_URL, lastModified: newest([projectsChanged, papersChanged, articlesChanged]) },
    { url: `${SITE_URL}/projects`, lastModified: projectsChanged },
    { url: `${SITE_URL}/research`, lastModified: papersChanged },
    { url: `${SITE_URL}/ai-lab`, lastModified: evaluationReport.date },
    { url: `${SITE_URL}/writing`, lastModified: articlesChanged },
    { url: `${SITE_URL}/services` },
    { url: `${SITE_URL}/privacy` },
    ...projects.map((p) => ({
      url: `${SITE_URL}/projects/${p.slug}`,
      lastModified: p.updatedAt,
    })),
    ...papers.map((paper) => ({ url: `${SITE_URL}/research/${paper.slug}`, lastModified: paper.updatedAt })),
    ...articles.map((article) => ({ url: `${SITE_URL}/writing/${article.slug}`, lastModified: article.updated })),
  ];
}
