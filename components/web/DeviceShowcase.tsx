"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { cveeProject, cveeScreens, sapProjects } from "@/lib/data/projects";
import type { Project } from "@/lib/types";
import { useWebScroll } from "@/lib/web-scroll-context";
import { ProjectCard } from "./ProjectCard";

type Props = {
  device: "iphone" | "desktop";
  index: number;
  total: number;
  onSelect: (project: Project) => void;
};

function phoneLabel(screen?: string) {
  return screen ? `CVee on iPhone 17 Pro Max — ${screen}` : "Cosmic Orange iPhone 17 Pro Max";
}

export function DeviceShowcase({ device, index, total, onSelect }: Readonly<Props>) {
  const isPhone = device === "iphone";
  const previews = isPhone ? cveeScreens : sapProjects;
  const count = previews.length;
  const firstStep = isPhone ? 0 : 1;
  const { scrollContainerRef } = useWebScroll();
  const rootRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const navigate = useRef<(step: number) => void>(null);
  const [step, setStep] = useState(firstStep);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const number = isPhone ? index : index + step - 1;
  const project = isPhone ? cveeProject : sapProjects[step - 1];
  const screen = isPhone ? cveeScreens[step - 1]?.title : project.techStack.slice(0, 2).join(" · ");
  const imageLabel = isPhone ? phoneLabel(screen) : `Desktop and monitor showing ${project.title}`;
  const controlsLabel = isPhone ? "preview" : "SAP project";

  useEffect(() => {
    const root = rootRef.current;
    const canvas = canvasRef.current;
    const scroller = scrollContainerRef.current;
    if (!root || !canvas || !scroller) return;

    const controller = new AbortController();
    const { signal } = controller;
    const media = gsap.matchMedia();
    let timeout: number;
    const dispose = () => {
      controller.abort();
      window.clearTimeout(timeout);
      media.revert();
      navigate.current = null;
    };
    const fail = () => {
      if (signal.aborted) return;
      dispose();
      setState("failed");
    };

    const load = async () => {
      const create = isPhone
        ? (await import("./iphone")).createIPhone
        : (await import("./desktop")).createDesktop;
      if (signal.aborted) return;
      const images = isPhone ? cveeScreens.map((s) => s.image) : sapProjects.map((p) => p.thumbnail);
      const model = await create(canvas, images, signal);
      signal.addEventListener("abort", model.dispose);
      window.clearTimeout(timeout);
      gsap.registerPlugin(ScrollTrigger);
      media.add({ all: "all", reduced: "(prefers-reduced-motion: reduce)" }, ({ conditions }) => {
        const reduced = !!conditions?.reduced;
        const pose = { position: reduced ? 1 : 0 };
        let active = -1;
        const render = () => {
          if (signal.aborted) return;
          const position = Math.min(pose.position, count);
          model.draw(position);
          const step = Math.max(firstStep, Math.round(position));
          if (step !== active) {
            active = step;
            setStep(step);
          }
        };
        const resize = () => {
          model.resize();
          render();
        };
        resize();
        const observer = new ResizeObserver(resize);
        observer.observe(canvas);
        if (reduced) {
          navigate.current = (step) => {
            pose.position = step;
            render();
          };
        } else {
          const duration = count + 0.45;
          const animation = gsap.to(pose, {
            position: duration, ease: "none", onUpdate: render,
            scrollTrigger: {
              trigger: root, scroller, start: "top top", end: "bottom bottom", scrub: 0.4,
            },
          });
          navigate.current = (step) => {
            const { start, end } = animation.scrollTrigger!;
            // ScrollTrigger smooths the model. Commit the target before a layout refresh can interrupt it.
            scroller.scrollTop = start + (end - start) * step / duration;
          };
        }
        return () => observer.disconnect();
      });
      setState("ready");
    };

    // Create a WebGL context only when this device approaches the viewport.
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      timeout = window.setTimeout(fail, 20_000);
      canvas.addEventListener("webglcontextlost", fail, { signal });
      load().catch(fail);
    }, { root: scroller, rootMargin: "150% 0px" });
    observer.observe(root);
    return () => {
      observer.disconnect();
      dispose();
    };
  }, [scrollContainerRef, isPhone, count, firstStep]);

  return (
    <article id={isPhone ? "cvee" : "sap"} className="device-showcase" ref={rootRef}
      data-model-state={state} aria-label={isPhone ? "CVee for iOS" : "Enterprise SAP solutions"}>
      <div className="device-pin">
        <div className="device-copy">
          <p className="mb-5 flex items-center gap-3 text-xs font-medium uppercase tracking-[.16em] text-primary">
            {String(number).padStart(2, "0")} / {String(total).padStart(2, "0")}
            <span className="h-px w-8 bg-current" /> {isPhone ? "iOS app" : "Enterprise SAP solutions"}
          </p>
          <div className="flex items-center gap-4">
            {isPhone && <Image src="/projects/cvee/icon.webp" alt="" width={64} height={64} className="size-16 rounded-[23%]" />}
            <h3 className="text-6xl font-semibold tracking-[-0.055em] text-balance">{project.title}</h3>
          </div>
          <p className="device-description mt-5 max-w-md text-lg leading-relaxed text-muted">{project.description}</p>
          <div className="device-actions mt-7 flex items-center gap-5">
            <button type="button" className="rounded-full bg-primary px-5 py-2.5 text-sm font-medium text-background hover:opacity-90"
              onClick={() => onSelect(project)}>View details</button>
            <a href={project.liveUrl ?? project.repoUrl} target="_blank" rel="noopener noreferrer"
              className="text-sm font-medium underline decoration-border underline-offset-4 hover:text-primary">
              {project.liveLabel ?? "View source"} ↗
            </a>
          </div>
          <div className="device-controls mt-10 flex max-w-sm items-center gap-3 border-t border-border pt-5">
            <div className="flex-1" aria-live="polite">
              <p className="text-sm font-medium">{screen ?? "Scroll to explore"}</p>
              <div className="mt-2 flex gap-1" aria-hidden="true">
                {previews.map(({ title }, i) => (
                  <span key={title} className={`h-0.5 w-7 ${i < step ? "bg-primary" : "bg-border"}`} />
                ))}
              </div>
            </div>
            {[-1, 1].map((direction) => (
              <button key={direction} type="button"
                aria-label={`${direction > 0 ? "Next" : "Previous"} ${controlsLabel}`}
                disabled={state !== "ready" || (direction < 0 ? step === firstStep : step === count)}
                onClick={() => navigate.current?.(step + direction)}
                className="grid size-11 place-items-center rounded-full border border-border hover:border-primary hover:text-primary disabled:opacity-35">
                <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5"
                  className={direction < 0 ? "rotate-180" : ""}>
                  <path d="M2 10h15m-6-6 6 6-6 6" />
                </svg>
              </button>
            ))}
          </div>
        </div>
        <div className={isPhone ? "iphone-device" : "desktop-device"}>
          {state === "loading" && <output className="absolute text-muted">Loading {isPhone ? "CVee" : "desktop"}…</output>}
          <canvas ref={canvasRef} aria-label={imageLabel} />
        </div>
      </div>
      <div className={`device-fallback mx-auto grid gap-8 ${isPhone ? "max-w-xl" : "md:grid-cols-2"}`}>
        {(isPhone ? [cveeProject] : sapProjects).map((item, i) => (
          <ProjectCard key={item.id} project={item} index={i} onSelect={onSelect} />
        ))}
      </div>
    </article>
  );
}
