import type { LucideIcon } from "lucide-react";
import {
  Activity,
  BadgeCheck,
  Ban,
  Banknote,
  BarChart3,
  Bell,
  Building2,
  CalendarClock,
  Car,
  CarFront,
  CircleCheckBig,
  CircleX,
  ClipboardCheck,
  FileClock,
  FileSignature,
  FileText,
  Gauge,
  History,
  Hourglass,
  KeyRound,
  Landmark,
  LayoutDashboard,
  LifeBuoy,
  ListChecks,
  MapPinned,
  Navigation,
  PieChart,
  Plus,
  ReceiptText,
  Route,
  ShieldAlert,
  Siren,
  Star,
  UserCog,
  UserPlus,
  Users,
  Wallet,
} from "lucide-react";

/**
 * The fleet menu (fleet_doc.md §6) — single source for the sidebar, the mobile
 * drawer, the breadcrumbs, the ⌘K command palette and the placeholder pages.
 * Order = order on screen.
 *
 * Labels live in messages: `nav.groups.<group key>` and `nav.items.<key>`.
 * `phase` is the fleet_plan.md phase that builds the page.
 *
 * A status page (e.g. "Pending verification") is the list page with a preset
 * filter, so its `href` carries a query string. The menu marks it active when
 * the path matches **and** every query value in its href is in the URL.
 */
export type NavKey =
  | "dashboard"
  | "live"
  | "drivers"
  | "driversNew"
  | "driversPending"
  | "driversActive"
  | "driversSuspended"
  | "driversRejected"
  | "vehicles"
  | "vehiclesNew"
  | "vehiclesExpiring"
  | "rides"
  | "ridesOngoing"
  | "ridesScheduled"
  | "ridesCompleted"
  | "ridesCancelled"
  | "earnings"
  | "settlements"
  | "payouts"
  | "payments"
  | "performance"
  | "reviews"
  | "zones"
  | "safetyAlerts"
  | "safetyInsights"
  | "documents"
  | "documentsExpiring"
  | "profile"
  | "agreement"
  | "bank"
  | "notifications"
  | "activity"
  | "password"
  | "support";

export type NavGroupKey =
  | "overview"
  | "drivers"
  | "vehicles"
  | "rides"
  | "money"
  | "performance"
  | "safety"
  | "compliance"
  | "account"
  | "help";

export type NavItem = {
  key: NavKey;
  /** Locale-free; may carry a preset filter (`/drivers?status=pending`). */
  href: `/${string}`;
  icon: LucideIcon;
  phase: string;
  /** Extra words (PT and EN) the command palette matches on, besides the label. */
  keywords?: string[];
};

/** `icon` heads the group's drawer in the sidebar and stands for it on the icon rail. */
export type NavGroup = { key: NavGroupKey; icon: LucideIcon; items: NavItem[] };

export const NAV: NavGroup[] = [
  {
    key: "overview",
    icon: Gauge,
    items: [
      {
        key: "dashboard",
        href: "/dashboard",
        icon: LayoutDashboard,
        phase: "P7",
        keywords: ["kpi", "home", "início", "resumo"],
      },
      {
        key: "live",
        href: "/live",
        icon: MapPinned,
        phase: "P12",
        keywords: ["map", "mapa", "tracking", "localização", "tempo real"],
      },
    ],
  },
  {
    key: "drivers",
    icon: Users,
    items: [
      { key: "drivers", href: "/drivers", icon: Users, phase: "P8", keywords: ["motoristas"] },
      {
        key: "driversNew",
        href: "/drivers/new",
        icon: UserPlus,
        phase: "P8",
        keywords: ["new driver", "novo motorista", "add"],
      },
      {
        key: "driversPending",
        href: "/drivers?status=pending",
        icon: Hourglass,
        phase: "P8",
        keywords: ["verification", "verificação", "review"],
      },
      { key: "driversActive", href: "/drivers?status=active", icon: BadgeCheck, phase: "P8" },
      { key: "driversSuspended", href: "/drivers?status=suspended", icon: Ban, phase: "P8" },
      { key: "driversRejected", href: "/drivers?status=rejected", icon: CircleX, phase: "P8" },
    ],
  },
  {
    key: "vehicles",
    icon: Car,
    items: [
      {
        key: "vehicles",
        href: "/vehicles",
        icon: CarFront,
        phase: "P10",
        keywords: ["cars", "carros", "viaturas", "matrícula", "plate"],
      },
      { key: "vehiclesNew", href: "/vehicles/new", icon: Plus, phase: "P10" },
      {
        key: "vehiclesExpiring",
        href: "/vehicles?expiring=30",
        icon: CalendarClock,
        phase: "P10",
        keywords: ["insurance", "seguro", "inspeção", "inspection"],
      },
    ],
  },
  {
    key: "rides",
    icon: Route,
    items: [
      { key: "rides", href: "/rides", icon: Route, phase: "P11", keywords: ["trips", "viagens"] },
      { key: "ridesOngoing", href: "/rides?tab=ongoing", icon: Navigation, phase: "P11" },
      { key: "ridesScheduled", href: "/rides?tab=scheduled", icon: CalendarClock, phase: "P11" },
      { key: "ridesCompleted", href: "/rides?tab=completed", icon: CircleCheckBig, phase: "P11" },
      { key: "ridesCancelled", href: "/rides?tab=cancelled", icon: CircleX, phase: "P11" },
    ],
  },
  {
    key: "money",
    icon: Wallet,
    items: [
      {
        key: "earnings",
        href: "/earnings",
        icon: BarChart3,
        phase: "P13",
        keywords: ["revenue", "receitas", "ganhos"],
      },
      {
        key: "settlements",
        href: "/settlements",
        icon: ReceiptText,
        phase: "P13",
        keywords: ["statements", "extratos", "liquidações", "commission", "comissão"],
      },
      {
        key: "payouts",
        href: "/payouts",
        icon: Banknote,
        phase: "P14",
        keywords: ["driver payments", "pagamentos aos motoristas"],
      },
      {
        key: "payments",
        href: "/payments",
        icon: History,
        phase: "P14",
        keywords: ["history", "histórico", "transactions", "movimentos"],
      },
    ],
  },
  {
    key: "performance",
    icon: PieChart,
    items: [
      { key: "performance", href: "/performance", icon: Activity, phase: "P15" },
      {
        key: "reviews",
        href: "/reviews",
        icon: Star,
        phase: "P15",
        keywords: ["ratings", "avaliações", "classificações"],
      },
      {
        key: "zones",
        href: "/zones",
        icon: MapPinned,
        phase: "P15",
        keywords: ["heatmap", "mapa de calor", "areas", "áreas"],
      },
    ],
  },
  {
    key: "safety",
    icon: ShieldAlert,
    items: [
      {
        key: "safetyAlerts",
        href: "/safety/alerts",
        icon: Siren,
        phase: "P16",
        keywords: ["sos", "emergency", "emergência", "incidents", "incidentes"],
      },
      { key: "safetyInsights", href: "/safety/insights", icon: BarChart3, phase: "P16" },
    ],
  },
  {
    key: "compliance",
    icon: ClipboardCheck,
    items: [
      {
        key: "documents",
        href: "/documents",
        icon: FileText,
        phase: "P17",
        keywords: ["documentos", "licence", "carta", "tvde", "compliance"],
      },
      {
        key: "documentsExpiring",
        href: "/documents?expiring=30",
        icon: FileClock,
        phase: "P17",
        keywords: ["expiry", "validade", "caducar"],
      },
    ],
  },
  {
    key: "account",
    icon: UserCog,
    items: [
      {
        key: "profile",
        href: "/account/profile",
        icon: Building2,
        phase: "P20",
        keywords: ["company", "empresa", "perfil"],
      },
      {
        key: "agreement",
        href: "/account/agreement",
        icon: FileSignature,
        phase: "P20",
        keywords: ["contract", "contrato", "acordo", "sign", "assinar"],
      },
      {
        key: "bank",
        href: "/account/bank",
        icon: Landmark,
        phase: "P20",
        keywords: ["iban", "banco", "payment preferences", "preferências"],
      },
      { key: "notifications", href: "/notifications", icon: Bell, phase: "P18" },
      {
        key: "activity",
        href: "/account/activity",
        icon: ListChecks,
        phase: "P20",
        keywords: ["log", "registo", "audit"],
      },
      {
        key: "password",
        href: "/account/password",
        icon: KeyRound,
        phase: "P20",
        keywords: ["palavra-passe", "security", "segurança"],
      },
    ],
  },
  {
    key: "help",
    icon: LifeBuoy,
    items: [
      {
        key: "support",
        href: "/support",
        icon: LifeBuoy,
        phase: "P19",
        keywords: ["chat", "help", "ajuda", "suporte", "ticket"],
      },
    ],
  },
];

export const NAV_ITEMS: NavItem[] = NAV.flatMap((group) => group.items);

/** `/drivers?status=pending` → `{ path: "/drivers", query: [["status", "pending"]] }`. */
export function splitHref(href: string) {
  const [path = "/", search = ""] = href.split("?");
  return { path, query: [...new URLSearchParams(search).entries()] };
}

/**
 * The nav entry for a (locale-free) pathname and its query string. The entry
 * whose path matches (exactly, or as a parent of the current page) and whose
 * preset filters are all in the URL wins; a longer path beats a shorter one,
 * then more matching filters beat fewer.
 */
export function findNavItem(
  pathname: string,
  search: URLSearchParams | null = null,
): { item: NavItem; group: NavGroup } | null {
  let best: { item: NavItem; group: NavGroup; score: number } | null = null;
  for (const group of NAV) {
    for (const item of group.items) {
      const { path, query } = splitHref(item.href);
      const pathMatch = pathname === path || pathname.startsWith(`${path}/`);
      // Preset filters only count on the list page itself, not on a record below it.
      const queryMatch =
        query.length === 0 ||
        (pathname === path && query.every(([key, value]) => search?.get(key) === value));
      if (!pathMatch || !queryMatch) continue;
      const score = path.length * 100 + query.length;
      if (!best || score > best.score) best = { item, group, score };
    }
  }
  return best && { item: best.item, group: best.group };
}
