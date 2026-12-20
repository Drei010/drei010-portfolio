"use client";

import { useEffect, useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { SplitText } from "gsap/SplitText";
import { Project } from "@/lib/types";
import { useWebScroll } from "@/lib/web-scroll-context";
import type { createMacBook } from "./macbook";

type ProjectShowcaseProps = {
  projects: Project[];
  total: number;
  onSelect: (project: Project) => void;
  projectRefs?: (id: string, el: HTMLElement | null) => void;
};

type MacBook = Awaited<ReturnType<typeof createMacBook>>;

function animateProjects(root: HTMLElement, scroller: HTMLElement, laptop: MacBook, reduced: boolean) {
  const pin = root.querySelector<HTMLElement>(".project-showcase-pin")!;
  const panels = Array.from(root.querySelectorAll("article"));
  const { pose, draw, resize } = laptop;
  const setActive = (index: number) => {
    pose.project = index;
    panels.forEach((panel, i) => {
      panel.inert = i !== index;
      panel.setAttribute("aria-hidden", String(i !== index));
      panel.dataset.showcaseActive = String(i === index);
    });
  };

  pose.reduced = reduced;
  pose.orbit = pose.lid = reduced ? 1 : 0;
  setActive(0);
  resize();
  draw();

  const sequence = reduced ? null : projectTimeline(panels, laptop, setActive);
  const screens = sequence ? Math.max(7, sequence.duration()) : panels.length;
  const distance = () => window.innerHeight * screens;
  const trigger = ScrollTrigger.create({
    animation: sequence ?? undefined,
    trigger: root,
    scroller,
    start: "top top",
    end: () => `+=${distance()}`,
    scrub: reduced ? false : 0.8,
    onUpdate: ({ progress }) => {
      if (!reduced) return;
      const index = Math.min(Math.floor(progress * panels.length), panels.length - 1);
      if (pose.project !== index) {
        setActive(index);
        draw();
      }
    },
    onRefreshInit: () => {
      root.style.height = `${pin.offsetHeight + distance()}px`;
    },
  });
  const observer = new ResizeObserver(resize);
  observer.observe(pin);
  ScrollTrigger.refresh();

  return () => {
    observer.disconnect();
    trigger.kill();
    root.style.height = "";
  };
}

function projectTimeline(panels: HTMLElement[], { pose, previews, draw }: MacBook, setActive: (index: number) => void) {
  const sequence = gsap.timeline({ defaults: { ease: "none" }, onUpdate: draw });
  if (panels.length > 1) gsap.set(panels.slice(1), { autoAlpha: 0 });

  // The lid stays shut for the first 12% of the original camera orbit.
  const ease = gsap.parseEase("sine.inOut");
  sequence
    .to(pose, { orbit: 1, duration: 1, ease })
    .to(pose, {
      lid: 1,
      duration: 1,
      ease: (time: number) => {
        const progress = (Math.max(0, ease(time) - 0.12) / 0.88) ** 1.6;
        return progress * progress * (3 - 2 * progress);
      },
    }, 0);

  panels.forEach((panel, index) => {
    const title = panel.querySelector(".project-showcase-title");
    const actions = panel.querySelector(".project-showcase-actions");
    const reveal = { progress: 0 };
    let lines: gsap.core.Tween;
    const split = new SplitText(panel.querySelector(".project-showcase-description"), {
      type: "lines",
      linesClass: "project-showcase-line",
      autoSplit: true,
      onSplit: (text) => {
        lines = gsap.fromTo(text.lines, { autoAlpha: 0, y: 22 }, {
          autoAlpha: 1, y: 0, duration: 0.35, stagger: 0.18, ease: "none", paused: true,
        });
        // Reflow changes the stagger duration. Restore progress instead of elapsed time.
        lines.progress(reveal.progress);
      },
      onRevert: () => lines.kill(),
    });
    gsap.set([title, actions], { autoAlpha: 0, y: 22 });

    if (index > 0) {
      sequence
        .to(pose, { lid: 0, duration: 1, ease })
        .to(panels[index - 1], {
          autoAlpha: 0, duration: 0.2,
          onUpdate: function () {
            const active = this.progress() >= 0.5 ? index : index - 1;
            if (pose.project !== active) setActive(active);
          },
        })
        .to(panel, { autoAlpha: 1, duration: 0.2 }, "<")
        .to(pose, { lid: 1, duration: 1, ease }, "+=0.35");
    }
    const openedAt = sequence.duration();
    sequence
      .to(title, { autoAlpha: 1, y: 0, duration: 0.35 })
      .to(reveal, {
        progress: 1,
        duration: 0.35 + 0.18 * Math.max(0, split.lines.length - 1),
        onUpdate: () => { lines.progress(reveal.progress); },
      })
      .to(actions, { autoAlpha: 1, y: 0, duration: 0.3 });
    if (previews[index].src) {
      sequence.to(previews[index], { progress: 1, duration: 2.25 }, openedAt + 0.35);
    }
    sequence.to({}, { duration: 0.55 });
  });

  return sequence;
}

export function ProjectShowcase({
  projects,
  total,
  onSelect,
  projectRefs,
}: Readonly<ProjectShowcaseProps>) {
  const { scrollContainerRef } = useWebScroll();
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const root = rootRef.current;
    const canvas = canvasRef.current;
    const scroller = scrollContainerRef.current;
    if (!root || !canvas || !scroller || !projects.length) return;

    const controller = new AbortController();
    const { signal } = controller;
    const media = gsap.matchMedia();
    let laptop: MacBook | undefined;

    const dispose = () => {
      controller.abort();
      media.revert();
      laptop?.dispose();
    };
    // The phone can already be in use when the laptop's scroll track expands.
    const preservePosition = (changeLayout: () => void) => {
      const phone = document.getElementById("cvee");
      if (!phone || root.getBoundingClientRect().bottom > scroller.getBoundingClientRect().top) {
        return changeLayout();
      }
      // Use the same layout coordinates as scrollTop when the track changes height.
      const top = phone.offsetTop - scroller.scrollTop;
      changeLayout();
      scroller.scrollTop = phone.offsetTop - top;
    };
    const fallback = () => {
      if (signal.aborted) return;
      preservePosition(() => {
        root.dataset.modelState = "failed";
        dispose();
        ScrollTrigger.refresh();
      });
    };

    const setup = async () => {
      const { createMacBook } = await import("./macbook");
      if (signal.aborted) return;
      const model = await createMacBook(canvas, projects, signal);
      laptop = model;
      canvas.addEventListener("webglcontextlost", fallback, { signal });
      gsap.registerPlugin(ScrollTrigger, SplitText);
      preservePosition(() => {
        root.dataset.modelState = "ready";
        media.add({ all: "all", reduced: "(prefers-reduced-motion: reduce)" }, ({ conditions }) =>
          animateProjects(root, scroller, model, !!conditions?.reduced)
        );
      });
    };

    root.dataset.modelState = "loading";
    const timeout = window.setTimeout(fallback, 20_000);
    setup().catch(fallback).finally(() => window.clearTimeout(timeout));
    return () => {
      window.clearTimeout(timeout);
      if (!signal.aborted) dispose();
    };
  }, [projects, scrollContainerRef]);

  return (
    <div ref={rootRef} className="project-showcase" data-testid="project-showcase" data-model-state="loading">
      <output className="project-showcase-loading">Loading MacBook…</output>
      <div className="project-showcase-pin">
        <div className="project-showcase-grid">
          <div className="project-showcase-copy">
            <div className="project-showcase-hint mb-8 flex items-center gap-3 text-xs uppercase tracking-[0.2em] text-muted">
              <span className="h-px w-8 bg-primary" />
              <span>Scroll to explore</span>
            </div>
            <div className="project-showcase-panels">
              {projects.map((project, index) => (
                <article
                  key={project.id}
                  ref={(element) => {
                    if (!element) {
                      projectRefs?.(project.id, null);
                    } else if (element.offsetParent) {
                      projectRefs?.(project.id, element);
                    }
                  }}
                  className="project-showcase-panel"
                  aria-hidden={index !== 0}
                  inert={index !== 0}
                >
                  <p className="mb-3 text-sm font-medium text-primary">{String(index + 1).padStart(2, "0")} / {String(total).padStart(2, "0")}</p>
                  <h3 className="project-showcase-title mb-4 text-4xl font-semibold tracking-[-0.05em] sm:text-5xl">
                    {project.title}
                  </h3>
                  <p className="project-showcase-description max-w-lg text-lg leading-relaxed text-muted">
                    {project.description}
                  </p>
                  <div className="project-showcase-actions mt-8 flex flex-wrap items-center gap-4">
                    <button
                      type="button"
                      className="rounded-full bg-primary px-5 py-2.5 text-sm font-medium text-background transition-opacity hover:opacity-90"
                      onClick={() => onSelect(project)}
                    >
                      View details
                    </button>
                    <a
                      href={project.liveUrl ?? project.repoUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-sm font-medium text-foreground underline decoration-border underline-offset-4 transition-colors hover:text-primary"
                    >
                      {project.liveUrl ? "Live site ↗" : "View source ↗"}
                    </a>
                  </div>
                </article>
              ))}
            </div>
          </div>

          <div className="project-showcase-device" aria-label="MacBook Air showing project previews" role="img">
            <canvas ref={canvasRef} className="project-showcase-canvas" />
          </div>
        </div>
      </div>
    </div>
  );
}
