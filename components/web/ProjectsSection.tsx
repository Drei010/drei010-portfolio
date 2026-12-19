"use client";

import { useState } from "react";
import { ProjectCard } from "@/components/web/ProjectCard";
import { ProjectModal } from "@/components/web/ProjectModal";
import { ProjectShowcase } from "@/components/web/ProjectShowcase";
import { IPhoneShowcase } from "@/components/web/IPhoneShowcase";
import { AnimatedHeading } from "@/components/web/AnimatedHeading";
import { Project } from "@/lib/types";

type ProjectsSectionProps = {
  projects: Project[];
  activeSkill?: string | null;
  projectRefs?: (id: string, el: HTMLElement | null) => void;
};

export function ProjectsSection({
  projects,
  activeSkill,
  projectRefs,
}: ProjectsSectionProps) {
  const total = projects.length + 1;
  const [selectedProject, setSelectedProject] = useState<Project | null>(null);

  return (
    <section id="projects" className="border-y border-border/70 bg-surface/45 px-5 py-24 sm:px-8 lg:px-12">
      <div className="mx-auto max-w-7xl">
        <div className="mb-12 flex items-end justify-between gap-6 border-b border-border/70 pb-6">
          <AnimatedHeading className="text-3xl font-semibold tracking-[-0.04em] sm:text-4xl">
            Selected projects
          </AnimatedHeading>
          <div className="flex items-center gap-5 text-sm">
            <a className="whitespace-nowrap text-primary hover:underline" href="#cvee">CVee for iOS ↓</a>
            <span className="hidden text-muted sm:block">{total} builds</span>
          </div>
        </div>
        <ProjectShowcase
          projects={projects}
          total={total}
          onSelect={setSelectedProject}
          projectRefs={projectRefs}
        />
        <div className="project-cards-fallback grid gap-8 lg:grid-cols-2">
          {projects.map((project, index) => (
            <ProjectCard
              key={project.id}
              project={project}
              index={index}
              onSelect={setSelectedProject}
              highlighted={
                !!activeSkill && project.techStack.includes(activeSkill)
              }
              cardRef={(el) => {
                if (!el) {
                  projectRefs?.(project.id, null);
                } else if (el.offsetParent) {
                  projectRefs?.(project.id, el);
                }
              }}
            />
          ))}
        </div>
        <IPhoneShowcase onSelect={setSelectedProject} index={total} />
      </div>
      <ProjectModal
        project={selectedProject}
        onClose={() => setSelectedProject(null)}
      />
    </section>
  );
}
