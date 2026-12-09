/**
 * Curated icon vocabulary (lucide-react, ISC license).
 *
 * The AI may only use these semantic names — each maps to one meaning, so the same idea
 * always gets the same picture across the product. Deliberately left out: sparkles, zap,
 * rocket, wand, brain, gem — the decorative "AI feature card" trio and friends.
 * Rules (enforced in lint): an icon never stands alone without a text label or aria-label,
 * never sits in a tinted tile above a heading, and at most one icon per list row.
 */
import * as L from "lucide-react";
import type { LucideIcon } from "lucide-react";

import type { IconName } from "../catalog/iconNames";
export { ICON_NAMES } from "../catalog/iconNames";

export const ICONS: Record<IconName, LucideIcon> = {
  home: L.House, dashboard: L.LayoutDashboard, wallet: L.Wallet, receipt: L.Receipt, chart: L.ChartLine,
  "trend-up": L.TrendingUp, "trend-down": L.TrendingDown, users: L.Users, user: L.User, company: L.Building2,
  briefcase: L.Briefcase, deal: L.Handshake, phone: L.Phone, mail: L.Mail, calendar: L.Calendar, clock: L.Clock,
  search: L.Search, filter: L.Funnel, settings: L.Settings, upload: L.Upload, "cloud-upload": L.CloudUpload,
  download: L.Download, file: L.File, document: L.FileText, folder: L.Folder, image: L.Image, link: L.Link,
  copy: L.Copy, add: L.Plus, remove: L.Minus, edit: L.Pencil, delete: L.Trash2, check: L.Check, done: L.CircleCheck, close: L.X,
  warning: L.TriangleAlert, info: L.Info, help: L.CircleHelp, lock: L.Lock, security: L.Shield, notify: L.Bell,
  tag: L.Tag, cart: L.ShoppingCart, package: L.Package, shipping: L.Truck, card: L.CreditCard, star: L.Star,
  bookmark: L.Bookmark, layers: L.Layers, grid: L.LayoutGrid, list: L.List, board: L.Columns3, flag: L.Flag,
  refresh: L.RefreshCw, external: L.ExternalLink, expand: L.ChevronDown, prev: L.ChevronLeft, next: L.ChevronRight,
  more: L.Ellipsis, view: L.Eye, globe: L.Globe, location: L.MapPin, book: L.BookOpen, message: L.MessageSquare,
  forward: L.ArrowRight, command: L.Command, enter: L.CornerDownLeft,
};


export function Icon({ name, size = 16, label }: { name?: string | null; size?: number; label?: string }) {
  const C = name ? (ICONS as Record<string, LucideIcon>)[name] : undefined;
  if (!C) return null;
  return <C size={size} strokeWidth={1.75} aria-hidden={label ? undefined : true} aria-label={label} style={{ flex: "none" }} />;
}
