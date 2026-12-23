import clsx from 'clsx';
import {
  BarChart3,
  BrainCircuit,
  Camera,
  Code2,
  Database,
  Film,
  GitBranch,
  KanbanSquare,
  LayoutGrid,
  Mic,
  Palette,
  PenTool,
  Sigma,
  Terminal,
  Type,
  type LucideIcon,
} from 'lucide-react';

interface CourseCoverProps {
  skillKey: string;
  category?: string;
  compact?: boolean;
  className?: string;
}

interface TileSpec {
  bg: string;
  badgeBg: string;
  label: string;
  Icon: LucideIcon;
}

const TILES: Record<string, TileSpec> = {
  ml: { bg: '#3B2F63', badgeBg: 'rgba(255,255,255,0.16)', label: 'ML / AI', Icon: BrainCircuit },
  python: { bg: '#164E63', badgeBg: 'rgba(255,255,255,0.16)', label: 'PYTHON', Icon: Terminal },
  sql: { bg: '#7C2D12', badgeBg: 'rgba(255,255,255,0.16)', label: 'SQL / DB', Icon: Database },
  react: { bg: '#1E3A5F', badgeBg: 'rgba(255,255,255,0.16)', label: 'REACT / TS', Icon: Code2 },
  figma: { bg: '#831843', badgeBg: 'rgba(255,255,255,0.16)', label: 'UI / UX', Icon: PenTool },
  graphic: { bg: '#9A3412', badgeBg: 'rgba(255,255,255,0.16)', label: 'GRAPHIC', Icon: Palette },
  video: { bg: '#27272A', badgeBg: 'rgba(255,255,255,0.16)', label: 'VIDEO', Icon: Film },
  data: { bg: '#14532D', badgeBg: 'rgba(255,255,255,0.16)', label: 'ANALYTICS', Icon: BarChart3 },
  speaking: { bg: '#9F1239', badgeBg: 'rgba(255,255,255,0.16)', label: 'SPEAKING', Icon: Mic },
  writing: { bg: '#3F3F46', badgeBg: 'rgba(255,255,255,0.16)', label: 'WRITING', Icon: Type },
  git: { bg: '#0F766E', badgeBg: 'rgba(255,255,255,0.16)', label: 'GIT FLOW', Icon: GitBranch },
  stats: { bg: '#854D0E', badgeBg: 'rgba(255,255,255,0.16)', label: 'STATS', Icon: Sigma },
  photo: { bg: '#1F2937', badgeBg: 'rgba(255,255,255,0.16)', label: 'PHOTO', Icon: Camera },
  pm: { bg: '#1E4620', badgeBg: 'rgba(255,255,255,0.16)', label: 'SCOPING', Icon: KanbanSquare },
  css: { bg: '#4C1D45', badgeBg: 'rgba(255,255,255,0.16)', label: 'LAYOUTS', Icon: LayoutGrid },
};

function resolveTile(skillKey: string, category?: string): TileSpec {
  const k = `${skillKey} ${category || ''}`.toLowerCase();
  if (k.includes('ml') || k.includes('machine')) return TILES.ml;
  if (k.includes('python')) return TILES.python;
  if (k.includes('sql') || k.includes('database')) return TILES.sql;
  if (k.includes('react') || k.includes('typescript')) return TILES.react;
  if (k.includes('figma') || k.includes('ui/ux') || k.includes('ui-ux')) return TILES.figma;
  if (k.includes('graphic')) return TILES.graphic;
  if (k.includes('video')) return TILES.video;
  if (k.includes('data analytics') || k.includes('pandas') || k.includes('sk-data')) return TILES.data;
  if (k.includes('speak')) return TILES.speaking;
  if (k.includes('writ')) return TILES.writing;
  if (k.includes('git')) return TILES.git;
  if (k.includes('stat') || k.includes('prob')) return TILES.stats;
  if (k.includes('photo')) return TILES.photo;
  if (k.includes('project') || k.includes('scoping') || k.includes('pm')) return TILES.pm;
  if (k.includes('css') || k.includes('layout')) return TILES.css;
  if (k.includes('design')) return TILES.figma;
  if (k.includes('program')) return TILES.python;
  return TILES.react;
}

/**
 * Distinct, high-contrast solid vector icon tile — zero washed-out monochrome
 * doodles, zero gradients, razor-sharp contrast so every course pops at a glance.
 */
export function CourseCover({ skillKey, category, compact = false, className }: CourseCoverProps) {
  const { bg, badgeBg, label, Icon } = resolveTile(skillKey, category);

  return (
    <div
      className={clsx(
        'relative flex h-full w-full items-center justify-center overflow-hidden',
        className
      )}
      style={{
        backgroundColor: bg,
        backgroundImage:
          'radial-gradient(rgba(255,255,255,0.12) 1px, transparent 1px)',
        backgroundSize: '18px 18px',
      }}
      aria-hidden="true"
    >
      {/* Subtle geometric accent ring */}
      <div
        className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full border-[14px]"
        style={{ borderColor: 'rgba(255,255,255,0.07)' }}
      />
      <div className="relative flex flex-col items-center gap-2 text-white">
        <div
          className={clsx(
            'flex items-center justify-center rounded-2xl',
            compact ? 'h-12 w-12' : 'h-14 w-14'
          )}
          style={{ backgroundColor: badgeBg }}
        >
          <Icon size={compact ? 26 : 30} strokeWidth={2.1} className="text-white" />
        </div>
        <span className="font-mono-num text-[11px] font-semibold tracking-[0.14em] text-white/85">
          {label}
        </span>
      </div>
    </div>
  );
}
