import { BookOpen, ChartScatter, Columns3, Database, Gauge, NotebookPen, Orbit, Rotate3d, Settings, TrendingUp } from "lucide-react";

export const NAV = [
  { href: "/", label: "Overview", icon: Gauge },
  { href: "/explorer", label: "Propulsion Explorer", icon: Rotate3d },
  { href: "/database", label: "Engine Database", icon: Database },
  { href: "/compare", label: "Compare Systems", icon: Columns3 },
  { href: "/analysis", label: "Performance Analysis", icon: TrendingUp },
  { href: "/library", label: "Research Library", icon: BookOpen },
  { href: "/intelligence", label: "Data Intelligence", icon: ChartScatter },
  { href: "/mission", label: "Mission Design Lab", icon: Orbit },
  { href: "/notebook", label: "Engineering Notebook", icon: NotebookPen },
  { href: "/settings", label: "Settings", icon: Settings },
];

export const QUICK_ACTIONS = [
  { label: "Compare systems", href: "/compare" },
  { label: "Run a calculation", href: "/analysis#calculator" },
  { label: "Plan a mission", href: "/mission" },
  { label: "New notebook entry", href: "/notebook?new=1" },
  { label: "Import data", href: "/library#import" },
];

export function isActive(path: string, href: string) {
  return href === "/" ? path === "/" : path === href || path.startsWith(href + "/");
}
