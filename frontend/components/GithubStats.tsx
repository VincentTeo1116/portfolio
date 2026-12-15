import Reveal from "@/components/Reveal";
import AnimatedArrow from "@/components/AnimatedArrow";
import PartHeading from "@/components/PartHeading";
import StatCounter from "@/components/StatCounter";
import ContributionGraph from "@/components/ContributionGraph";
import { getGithubStats } from "@/lib/github";

// Renders nothing if GitHub's API fails or the URL isn't valid, so a GitHub hiccup can't break the homepage.
const MIN_FOLLOWERS_SHOWN = 25;

export default async function GithubStats({ githubUrl }: { githubUrl: string | undefined }) {
  const stats = await getGithubStats(githubUrl);
  if (!stats) return null;

  return (
    <div id="github-activity" className="mt-12 scroll-mt-24">
      <div className="mx-auto max-w-6xl px-6">
        <PartHeading number="01" title="Activity" />

        <Reveal delay={100}>
          <div className="mt-8 flex flex-wrap gap-x-14 gap-y-6">
            <StatCounter value={stats.publicRepos} label="Public repos" />
            {/* A zero or tiny figure reads as "nobody cares" rather than "just starting", so these show only once they help. */}
            {stats.totalStars > 0 && <StatCounter value={stats.totalStars} label="Stars earned" />}
            {stats.followers >= MIN_FOLLOWERS_SHOWN && <StatCounter value={stats.followers} label="Followers" />}
            {stats.contributions && (
              <StatCounter value={stats.contributions.totalContributions} label="Contributions (1y)" />
            )}
          </div>
        </Reveal>

        {stats.contributions && (
          <Reveal delay={150}>
            <ContributionGraph calendar={stats.contributions} />
          </Reveal>
        )}

        {stats.topLanguages.length > 0 && (
          <Reveal delay={200}>
            <div className="mt-8 flex flex-wrap gap-2">
              {stats.topLanguages.map((lang) => (
                <span
                  key={lang}
                  className="rounded-full border border-border bg-surface px-3 py-1 text-xs text-text-secondary"
                >
                  {lang}
                </span>
              ))}
            </div>
          </Reveal>
        )}

        <Reveal delay={300}>
          <a
            href={`https://github.com/${stats.username}`}
            target="_blank"
            rel="noreferrer"
            className="mt-8 inline-block text-sm font-medium text-indigo-600 dark:text-indigo-300 hover:underline"
          >
            View full GitHub profile <AnimatedArrow direction="up-right" />
          </a>
        </Reveal>
      </div>
    </div>
  );
}
