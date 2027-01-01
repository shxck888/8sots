"use client";

import { Banknote, Bell, CalendarDays, CalendarHeart, ClipboardCheck, Clock3, CloudRain, FileClock, KeyRound, LayoutDashboard, QrCode, Settings, SlidersHorizontal, UsersRound } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

type PermissionKey = "employees" | "schedules" | "attendance" | "breakNotifications" | "requests" | "payroll" | "settings" | "audit" | "access";
const items: Array<{ href: string; label: string; icon: typeof LayoutDashboard; exact?: boolean; permission?: PermissionKey; anyOf?: PermissionKey[]; allOf?: PermissionKey[] }> = [
  { href: "/", label: "工作台", icon: LayoutDashboard, exact: true },
  { href: "/notifications", label: "通知中心", icon: Bell },
  { href: "/admin/employees", label: "員工管理", icon: UsersRound, permission: "employees" },
  { href: "/admin/schedules", label: "排班管理", icon: CalendarDays, permission: "schedules" },
  { href: "/admin/holidays", label: "假日曆", icon: CalendarHeart, permission: "schedules" },
  { href: "/admin/attendance", label: "打卡紀錄", icon: Clock3, exact: true, permission: "attendance" },
  { href: "/admin/attendance/employees", label: "個別員工打卡", icon: CalendarDays, permission: "attendance" },
  { href: "/admin/break-reminders", label: "休息到時提醒", icon: Bell, permission: "breakNotifications" },
  { href: "/admin/attendance/qr-devices", label: "動態 QR 機器", icon: QrCode, permission: "attendance" },
  { href: "/admin/attendance-rules", label: "出勤規則", icon: SlidersHorizontal, permission: "attendance" },
  { href: "/admin/disaster-days", label: "天災停班", icon: CloudRain, allOf: ["attendance", "payroll"] },
  { href: "/admin/requests", label: "申請審核", icon: ClipboardCheck, permission: "requests" },
  { href: "/admin/annual-leave", label: "員工特休", icon: CalendarHeart, anyOf: ["requests", "employees"] },
  { href: "/admin/payroll", label: "薪資管理", icon: Banknote, permission: "payroll" },
  { href: "/admin/settings", label: "系統設定", icon: Settings, permission: "settings" },
  { href: "/admin/audit", label: "稽核紀錄", icon: FileClock, permission: "audit" },
  { href: "/admin/account", label: "帳號安全", icon: KeyRound },
];

export function AdminNav({ permissions }: { permissions: Record<PermissionKey, boolean> }) {
  const pathname = usePathname();
  return (
    <nav className="admin-nav" aria-label="管理後台導覽">
      {items.filter((item) => (!item.permission || permissions[item.permission]) && (!item.anyOf || item.anyOf.some((key) => permissions[key])) && (!item.allOf || item.allOf.every((key) => permissions[key]))).map(({ href, label, icon: Icon, exact }) => {
        const active = exact ? pathname === href : pathname.startsWith(href);
        return <Link className={active ? "active" : undefined} href={href} key={href}><Icon size={18} /> {label}</Link>;
      })}
    </nav>
  );
}
