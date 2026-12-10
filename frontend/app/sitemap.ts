import type { MetadataRoute } from "next";
import { getProjects, getResearch } from "@/lib/data";
import { SITE_URL } from "@/lib/seo";
import { articles } from "@/lib/writing";
import { evaluationReport } from "@/lib/evaluation-report";

// Same cadence as the homepage: newly added projects show up without waiting for a redeploy.
export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [projects, papers] = await Promise.all([getProjects(), getResearch()]);

  // The newest of a list of dates. Dates here are ISO text, which sorts in date order; missing ones are skipped.
  const newest = (dates: (string | undefined)[]) => dates.filter((date): date is string => Boolean(date)).sort().at(-1);
  const projectsChanged = newest(projects.map((p) => p.updatedAt));
  const papersChanged = newest(papers.map((paper) => paper.updatedAt));
  const articlesChanged = newest(articles.map((article) => article.updated));

  return [
    // A page built from several lists gets the date of whichever list changed last, so search engines know when to look again.
    // Services and Privacy are left without one: nothing here records when their fixed text last changed, and a guessed date is worse than none.
    { url: SITE_URL, lastModified: newest([projectsChanged, papersChanged, articlesChanged]) },
   