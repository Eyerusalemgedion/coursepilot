import {
  Atom,
  BookOpen,
  Brain,
  Briefcase,
  Calculator,
  Camera,
  ChartLine,
  Clapperboard,
  Code,
  Compass,
  Cpu,
  Database,
  Dna,
  Dumbbell,
  Feather,
  FlaskConical,
  Globe,
  GraduationCap,
  HeartPulse,
  Landmark,
  Languages,
  Leaf,
  Lightbulb,
  MessageCircle,
  Microscope,
  Music,
  Palette,
  PenLine,
  Scale,
  Shapes,
  Sigma,
  Smartphone,
  Terminal,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { spaceColor, spaceIcon, type SpaceIconName } from "@/lib/learning-spaces";
import { cn } from "@/lib/utils";

// Explicit imports (not `import * as icons`) so only these icons are bundled.
const ICONS: Record<SpaceIconName, LucideIcon> = {
  code: Code,
  terminal: Terminal,
  database: Database,
  cpu: Cpu,
  globe: Globe,
  smartphone: Smartphone,
  calculator: Calculator,
  sigma: Sigma,
  flask: FlaskConical,
  atom: Atom,
  dna: Dna,
  microscope: Microscope,
  leaf: Leaf,
  languages: Languages,
  message: MessageCircle,
  book: BookOpen,
  pen: PenLine,
  feather: Feather,
  palette: Palette,
  music: Music,
  camera: Camera,
  film: Clapperboard,
  landmark: Landmark,
  scale: Scale,
  briefcase: Briefcase,
  chart: ChartLine,
  brain: Brain,
  heart: HeartPulse,
  dumbbell: Dumbbell,
  wrench: Wrench,
  lightbulb: Lightbulb,
  graduation: GraduationCap,
  shapes: Shapes,
  compass: Compass,
};

export function SpaceGlyph({ icon, className }: { icon: string; className?: string }) {
  const Icon = ICONS[spaceIcon(icon).name];
  return <Icon className={className} aria-hidden="true" />;
}

/**
 * The coloured subject tile shown next to a space's name. Decorative: the
 * space's title is always shown as text beside it.
 */
export function SpaceTile({ icon, color, size = "md" }: { icon: string; color: string; size?: "sm" | "md" | "lg" }) {
  const box = { sm: "size-8 rounded-lg", md: "size-11 rounded-xl", lg: "size-14 rounded-2xl" }[size];
  const glyph = { sm: "size-4", md: "size-5", lg: "size-7" }[size];
  return (
    <span className={cn("inline-flex shrink-0 items-center justify-center", box, spaceColor(color).tile)}>
      <SpaceGlyph icon={icon} className={glyph} />
    </span>
  );
}
