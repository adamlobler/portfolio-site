import Link from "next/link";

import Project from "./Project";
import type { Project as ProjectData } from "../data/projects";

/**
 * One card plus whatever it links to. The homepage and `/works` both used to
 * inline the same three-branch ternary, and both built the internal href as a
 * bare `"airtime"` — a relative URL that happened to resolve correctly from
 * `/` and `/works` and would have broken anywhere else.
 */
export default function ProjectCard({ project }: { project: ProjectData }) {
  const card = (
    <Project
      path={project.path}
      title={project.title}
      link={project.link}
      tags={project.tags}
      description={project.description}
      desktopImage={project.desktopImage}
      mobileImage={project.mobileImage}
      size="large"
    />
  );

  if (project.path) {
    return (
      <Link href={`/${project.path}`} className="rule-box block">
        {card}
      </Link>
    );
  }

  if (project.link) {
    return (
      <a
        href={project.link}
        rel="noopener noreferrer"
        target="_blank"
        className="rule-box block"
      >
        {card}
      </a>
    );
  }

  return <div className="rule-box">{card}</div>;
}
