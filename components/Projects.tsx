import React from "react";
import ProjectCard from "./ProjectCard";
import projects from "../data/projects";

const Projects = () => {
  const featuredProjects = projects.slice(0, 4);
  return (
    <section className="rule-top pt-[var(--cmp-rule-inset)] my-24 space-y-12 xl:space-y-16">
      {/**
       * The four cards used to sit under no heading, so the longest run of
       * content on the homepage was a list of `<h2>`s with nothing naming
       * what the list was.
       */}
      <h2 className="text-h3 text-content-primary md:text-h2 text-left">
        Selected work
      </h2>
      {/* The wide gap is between cards only, not under the heading. */}
      <div className="space-y-32 xl:space-y-64">
        {featuredProjects.map((project) => (
          <ProjectCard key={project.title} project={project} />
        ))}
      </div>
    </section>
  );
};

export default Projects;
