import Link from "next/link";
import ContentShell from "@/components/ContentShell";
import AnimatedArrow from "@/components/AnimatedArrow";
import { getProjects } from "@/lib/data";
import { SITE_URL, absoluteUrl, contentMetadata, jsonLdString, metaDescription } from "@/lib/seo";

// Every project on one page, each with a plain link to its own page. The homepage shows the same projects inside a long page with
// a "show all" button; this list gives visitors and search engines one short page from which every project is one step away.
// Saving a project in admin refreshes it straight away; the hourly refresh is a safety net.
export const revalidate = 3600;

export const metadata = contentMetadata(
  "Projects: AI, Web Apps and Forecasting | Vincent Teo",
  "All of Vincent Teo's projects in one list: AI assistants, forecasting models, web apps, bots and hackathon builds, each with its own page.",
  "/projects"
);

export default async function ProjectsIndex() {
  const projects = await getProjects();
  const url = absoluteUrl("/projects");
  const data = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "CollectionPage",
        "@id": `${url}#page`,
        url,
        name: "Projects",
        inLanguage: "en",
        author: { "@id": `${SITE_URL}/#person` },
        mainEntity: {
          "@type": "ItemList",
          itemListElement: projects.map((project, index) => ({
            "@type": "ListItem",
            position: index + 1,
            name: project.title,
            url: absoluteUrl(`/projects/${project.slug}`),
          })),
        },
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Portfolio", item: SITE_URL },
          { "@type": "ListItem", position: 2, name: "Projects", item: url },
        ],
      },
    ],
  };

  return (
    <ContentShell eyebrow="Projects" title="Everything I have built" intro="Live apps, models, bots and hackathon builds. Open any of them for what it does, how it was built and where to try it.">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(data) }} />
      <div className="mt-12 space-y-6">
        {projects.length === 0 && <p className="text-text-secondary">No projects are published yet. Please check back soon.</p>}
        {projects.map((project) => (
          <section key={project.slug} className="rounded-2xl border border-border bg-surface p-6">
            {project.award && <p className="mb-3"><span className="inline-block rounded-xl bg-amber-400 px-2.5 py-1 text-xs font-medium text-amber-950">{project.award}</span></p>}
            <h2 className="text-2xl font-semibold leading-snug text-foreground">
              <Link href={`/projects/${project.slug}`} className="hover:text-indigo-500">{project.title}</Link>
            </h2>
            {project.role && <p className="mt-1 text-sm text-text-subtle">{project.role}</p>}
            <p className="mt-4 text-base leading-relaxed text-text-secondary">{metaDescription(project.description, 260)}</p>
            {project.tags.length > 0 && (
              <ul className="mt-4 flex flex-wrap gap-2">
                {project.tags.map((tag) => (
                  <li key={tag} className="rounded-full border border-border bg-surface-hover px-2.5 py-1 text-xs text-text-secondary">{tag}</li>
                ))}
              </ul>
            )}
            <Link href={`/projects/${project.slug}`} aria-label={`Open the project: ${project.title}`} className="mt-4 inline-flex min-h-11 items-center font-medium text-indigo-600 dark:text-indigo-300">
              Open the project <AnimatedArrow />
            </Link>
          </section>
        ))}
      </div>
    </ContentShell>
  );
}
