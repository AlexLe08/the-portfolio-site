import Link from "next/link";
import type { ReactNode } from "react";
import Markdown from "react-markdown";
import { jobHref, withQuery, type CharacterPanelConfig, type Job } from "@solution-nine/wol-character-panel";
import { CharacterWindow } from "@solution-nine/wol-character-panel/react";
import { AnchorGlide } from "@/components/AnchorGlide";
import { ProjectsUnavailable } from "@/components/ProjectsUnavailable";
import { Sheet } from "@/components/Sheet";
import { SmoothTargetLink } from "@/components/SmoothTargetLink";
import { StackTags } from "@/components/StackTags";
import { StatusMessage } from "@/components/StatusMessage";
import { ThemeToggle } from "@/components/ThemeToggle";
import {
  filterByStack,
  homeSections,
  PROJECTS_ANCHOR,
  readStackParam,
  STACK_PARAM,
  stackParamActive,
} from "@/lib/character-anchors";
import { renderLink, renderPortrait } from "@/lib/character-render";
import { showsTitleBlock, type ContentKey, type SiteContent } from "@/lib/content";
import type { ProjectSummary } from "@/lib/projects";

// The title block's facts row: fixed labels, editable values.
const FACTS: { label: string; key: ContentKey }[] = [
  { label: "role", key: "home.fact.role" },
  { label: "based in", key: "home.fact.location" },
  { label: "status", key: "home.fact.status" },
];

type Props = {
  config: CharacterPanelConfig;
  job: Job;
  content: SiteContent;
  // null when loading them failed.
  projects: ProjectSummary[] | null;
  // Where the job menu links (the admin preview keeps its own path).
  basePath?: string;
  // ?stack=, which filters the project list by one stack tag.
  stack?: string | string[];
  // ?tab= and ?page=, the window's tab and sub-tab (the first by default).
  tab?: string | string[];
  page?: string | string[];
  notice?: ReactNode;
};

// The home page's body, shared by app/page.tsx (published jobs only) and
// the admin preview (every job), so the preview can't drift from it.
export function HomeView({ config, job, content, projects, basePath, stack, tab, page, notice }: Props) {
  // The job's page sections, in slot order, labelled like their slots.
  // Their ids are the anchor targets the admin editor checks against.
  const sections = homeSections(config, job);
  // This job's page without the filter: where "Show all projects" goes.
  const jobUrl = jobHref(config, job.id, basePath);
  const filter = projects && filterByStack(projects, stack);
  const shown = filter?.projects ?? projects ?? [];
  // A reload of this page, filter included (none adds nothing).
  const retryHref = withQuery(jobUrl, { [STACK_PARAM]: readStackParam(stack) });

  return (
    <Sheet
      notice={notice}
      lead={
        <CharacterWindow
          config={config}
          job={job}
          tab={tab}
          page={page}
          basePath={basePath}
          // 1.x's default name for the region; 2.0 defaults to "Character panel".
          label="Character sheet"
          renderLink={renderLink}
          renderPortrait={renderPortrait}
          isParamActive={stackParamActive(stack)}
          parts={{ sockets: true, toolbar: true }}
          // The same switch as the site header's, in the gear-set row.
          gearSetEnd={<ThemeToggle variant="panel" />}
        />
      }
    >
      {/* The sheet's #anchor slots glide to their sections. */}
      <AnchorGlide />

      {showsTitleBlock(content) ? (
        <>
          <div className="title-block">
            <div className="title-block__heading">
              <h1 className="title-block__name">Alexander Le</h1>
              <p className="title-block__role">{content["home.role"]}</p>
            </div>
            <div className="title-block__facts">
              {FACTS.map(({ label, key }) => (
                <div className="title-block__fact" key={key}>
                  <div className="title-block__fact-label">{label}</div>
                  <div className="title-block__fact-value">{content[key]}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="intro home-intro">
            <Markdown>{content["home.intro"]}</Markdown>
          </div>
        </>
      ) : (
        // The character window names nobody in a heading, so the page keeps
        // its h1 for screen readers and the document outline.
        <h1 className="visually-hidden">Alexander Le</h1>
      )}

      {/* The project list comes first, right under the character sheet, so
          a stack filter changes it in view instead of scrolling the sheet
          away behind the job's sections, which follow it. */}
      <section className="home-section" aria-labelledby={`${PROJECTS_ANCHOR}-heading`}>
        {/* tabIndex -1: a jump here moves focus too (components/AnchorGlide.tsx). */}
        <div className="section-rule section-rule--projects" id={PROJECTS_ANCHOR} tabIndex={-1}>
          <h2 className="section-rule__label" id={`${PROJECTS_ANCHOR}-heading`}>
            Projects
          </h2>
        </div>

        {projects === null ? (
          <ProjectsUnavailable retryHref={retryHref} />
        ) : (
          <>
            {/* The URL's value isn't echoed: only a tag a project really has. */}
            {filter && (
              <StatusMessage tone="info">
                {filter.tag ? `Showing projects using ${filter.tag}. ` : "No published projects use that stack. "}
                <SmoothTargetLink href={withQuery(jobUrl, {}, PROJECTS_ANCHOR)}>Show all projects</SmoothTargetLink>
              </StatusMessage>
            )}
            {shown.length > 0 && (
              <ul className="project-list">
                {shown.map((project) => (
                  <li key={project.slug} className="project-card">
                    <h3 className="project-card__title">
                      <Link href={`/projects/${project.slug}`} className="project-card__link">
                        {project.title}
                      </Link>
                    </h3>
                    <p className="project-card__summary">{project.summary}</p>
                    <StackTags stack={project.stack} className="project-card__stack" />
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </section>

      {sections.map((slot) => (
        <section key={slot.id} className="home-section" aria-labelledby={`${slot.id}-heading`}>
          <div className="section-rule" id={slot.id} tabIndex={-1}>
            <h2 className="section-rule__label" id={`${slot.id}-heading`}>
              {slot.label}
            </h2>
          </div>
          <div className="intro job-section">
            <Markdown>{job.sections?.[slot.id]}</Markdown>
          </div>
        </section>
      ))}
    </Sheet>
  );
}
