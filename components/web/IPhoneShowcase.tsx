"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { cveeProject, cveeScreens } from "@/lib/data/projects";
import type { Project } from "@/lib/types";
import { useWebScroll } from "@/lib/web-scroll-context";
import { ProjectCard } from "./ProjectCard";

type Props = { index: number; onSelect: (project: Project) => void };

export function IPhoneShowcase({ index, onSelect }: Props) {
  const { scrollContainerRef } = useWebScroll();
  const rootRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const navigate = useRef<(step: number) => void>(null);
  const [step, setStep] = useState(0);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const number = String(index).padStart(2, "0");
  const screen = cveeScreens[step - 1];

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
      const { createIPhone } = await import("./iphone");
      if (signal.aborted) return;
      const phone = await createIPhone(canvas, cveeScreens.map((s) => s.image), signal);
      signal.addEventListener("abort", phone.dispose);
      window.clearTimeout(timeout);
      gsap.registerPlugin(ScrollTrigger);
      media.add({ all: "all", reduced: "(prefers-reduced-motion: reduce)" }, ({ conditions }) => {
        const reduced = !!conditions?.reduced;
        const pose = { position: reduced ? 1 : 0 };
        const count = cveeScreens.length;
        let active = -1;
        const render = () => {
          if (signal.aborted) return;
          const position = Math.min(pose.position, count);
          phone.draw(position);
          const step = Math.round(position);
          if (step !== active) {
            active = step;
            setStep(step);
          }
        };
        render();
        const resize = new ResizeObserver(render);
        resize.observe(canvas);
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
        return () => resize.disconnect();
      });
      setState("ready");
    };

    // Defer the second WebGL context until the phone approaches the viewport.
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
  }, [scrollContainerRef]);

  return (
    <article id="cvee" ref={rootRef} data-model-state={state} aria-label="CVee for iOS">
      <div className="iphone-pin">
        <div className="iphone-copy">
          <p className="mb-5 flex items-center gap-3 text-xs font-medium uppercase tracking-[.16em] text-primary">
            {number} / {number} <span className="h-px w-8 bg-current" /> iOS app
          </p>
          <div className="flex items-center gap-4">
            <Image src="/projects/cvee/icon.webp" alt="" width={64} height={64} className="size-16 rounded-[23%]" />
            <h3 className="text-6xl font-semibold tracking-[-0.055em]">{cveeProject.title}</h3>
          </div>
          <p className="iphone-description mt-5 max-w-md text-lg leading-relaxed text-muted">{cveeProject.description}</p>
          <div className="iphone-actions mt-7 flex items-center gap-5">
            <button type="button" className="rounded-full bg-primary px-5 py-2.5 text-sm font-medium text-background hover:opacity-90"
              onClick={() => onSelect(cveeProject)}>View details</button>
            <a href={cveeProject.repoUrl} target="_blank" rel="noopener noreferrer"
              className="text-sm font-medium underline decoration-border underline-offset-4 hover:text-primary">View source ↗</a>
          </div>
          <div className="iphone-controls mt-10 flex max-w-sm items-center gap-3 border-t border-border pt-5">
            <div className="flex-1" aria-live="polite">
              <p className="text-sm font-medium">{screen?.title ?? "Scroll to explore"}</p>
              <div className="mt-2 flex gap-1" aria-hidden="true">
                {cveeScreens.map(({ title }, i) => (
                  <span key={title} className={`h-0.5 w-7 ${i < step ? "bg-primary" : "bg-border"}`} />
                ))}
              </div>
            </div>
            {[-1, 1].map((direction) => (
              <button key={direction} type="button" aria-label={direction > 0 ? "Next preview" : "Previous preview"}
                disabled={state !== "ready" || (direction < 0 ? !step : step === cveeScreens.length)}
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
        <div className="iphone-device">
          {state === "loading" && <span role="status" className="absolute text-muted">Loading CVee…</span>}
          <canvas ref={canvasRef} role="img" aria-label={screen ? `CVee on iPhone 17 Pro Max — ${screen.title}` : "Cosmic Orange iPhone 17 Pro Max"} />
        </div>
      </div>
      <div className="iphone-fallback mx-auto max-w-xl">
        <ProjectCard project={cveeProject} index={0} onSelect={onSelect} />
      </div>
    </article>
  );
}
