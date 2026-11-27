import {
  LayoutDashboardIcon,
  InboxIcon,
  UsersIcon,
  KanbanSquareIcon,
  CheckSquareIcon,
  BookOpenIcon,
  UsersRoundIcon,
  WalletIcon,
  ShieldIcon,
  SettingsIcon,
  type LucideIcon,
} from "lucide-react";
import type { AppRole } from "@/lib/auth";

export type NavItem = {
  href: string;
  key: string; // key in the "nav" namespace
  icon: LucideIcon;
  section: "sectionWork" | "sectionSchool" | "sectionSystem";
  roles?: AppRole[]; // undefined = everyone
};

/** Single source of truth for the sidebar. Every feature page already has its slot here. */
export const NAV_ITEMS: NavItem[] = [
  { href: "/dashboard", key: "dashboard", icon: LayoutDashboardIcon, section: "sectionWork" },
  { href: "/inbox", key: "inbox", icon: InboxIcon, section: "sectionWork" },
  { href: "/contacts", key: "contacts", icon: UsersIcon, section: "sectionWork" },
  { href: "/deals", key: "deals", icon: KanbanSquareIcon, section: "sectionWork" },
  { href: "/tasks", key: "tasks", icon: CheckSquareIcon, section: "sectionWork" },
  { href: "/courses", key: "courses", icon: BookOpenIcon, section: "sectionSchool" },
  { href: "/groups", key: "groups", icon: UsersRoundIcon, section: "sectionSchool" },
  { href: "/payments", key: "payments", icon: WalletIcon, section: "sectionSchool" },
  { href: "/admin", key: "admin", icon: ShieldIcon, section: "sectionSystem", roles: ["admin"] },
  { href: "/settings", key: "settings", icon: SettingsIcon, section: "sectionSystem" },
];
