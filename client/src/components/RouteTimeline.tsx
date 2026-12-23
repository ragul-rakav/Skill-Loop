import { useRef } from 'react';
import { motion, useScroll, useTransform, useReducedMotion } from 'motion/react';

export interface RouteStop {
  key: string;
  label: string;
  title: string;
  detail: string;
  meta?: string;
}

export function ScrollRouteTimeline({ stops }: { stops: RouteStop[] }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const prefersReduced = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ['start 72%', 'end 65%'],
  });

  const lineScale = useTransform(scrollYProgress, [0, 1], [0, 1]);

  return (
    <div ref={containerRef} className="relative pl-10 md:pl-14">
      {/* Background faint dotted guide */}
      <div
        className="dotted-route-muted absolute bottom-3 left-[11px] top-3 w-[4px] md:left-[15px]"
        aria-hidden="true"
      />
      {/* Active terracotta dotted line drawn by scroll */}
      <motion.div
        className="dotted-route-line absolute bottom-3 left-[11px] top-3 w-[4px] origin-top md:left-[15px]"
        style={{ scaleY: prefersReduced ? 1 : lineScale }}
        aria-hidden="true"
      />

      <ol className="space-y-10 md:space-y-12">
        {stops.map((stop, idx) => (
          <RouteStopRow
            key={stop.key}
            stop={stop}
            index={idx}
            total={stops.length}
            scrollYProgress={scrollYProgress}
            prefersReduced={Boolean(prefersReduced)}
          />
        ))}
      </ol>
    </div>
  );
}

function RouteStopRow({
  stop,
  index,
  total,
  scrollYProgress,
  prefersReduced,
}: {
  stop: RouteStop;
  index: number;
  total: number;
  scrollYProgress: ReturnType<typeof useScroll>['scrollYProgress'];
  prefersReduced: boolean;
}) {
  const threshold = total <= 1 ? 0 : index / (total - 0.5);
  const dotOpacity = useTransform(scrollYProgress, [Math.max(0, threshold - 0.08), threshold + 0.02], [0.22, 1]);

  return (
    <li className="relative">
      <motion.span
        aria-hidden="true"
        className="absolute -left-[34px] top-[9px] h-[14px] w-[14px] rounded-full border-2 md:-left-[46px]"
        style={{
          borderColor: 'var(--accent)',
          backgroundColor: 'var(--paper)',
        }}
      />
      <motion.span
        aria-hidden="true"
        className="absolute -left-[34px] top-[9px] h-[14px] w-[14px] rounded-full md:-left-[46px]"
        style={{
          backgroundColor: 'var(--accent)',
          opacity: prefersReduced ? 1 : dotOpacity,
        }}
      />

      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <span className="font-mono-num text-[14px] font-medium text-accent">{stop.label}</span>
        {stop.meta && <span className="small-facts">{stop.meta}</span>}
      </div>
      <h3 className="mt-1 font-display text-[22px] font-semibold tracking-[-0.01em] text-ink md:text-[26px]">
        {stop.title}
      </h3>
      <p className="mt-1.5 max-w-[62ch] text-[17px] leading-[1.6] text-muted">{stop.detail}</p>
    </li>
  );
}
