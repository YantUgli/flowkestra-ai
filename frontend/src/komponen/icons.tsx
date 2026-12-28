"use client";

import {
  ArrowDown,
  ArrowsDownUp,
  ArrowUp,
  Buildings,
  CalendarBlank,
  CaretDown,
  ChartBar,
  ChatCircleText,
  Check,
  CheckSquare,
  ClockCounterClockwise,
  Code,
  Compass,
  Copy,
  CreditCard,
  DotsSixVertical,
  DownloadSimple,
  FileText,
  GearSix,
  Globe,
  House,
  ImageSquare,
  Kanban,
  List,
  LockSimple,
  MagnifyingGlass,
  Microphone,
  Palette,
  PaperPlaneRight,
  PencilSimple,
  PlugsConnected,
  Plus,
  Printer,
  QrCode,
  Receipt,
  ShieldCheck,
  Sidebar,
  SidebarSimple,
  SlidersHorizontal,
  Stack,
  Tag,
  TextAlignLeft,
  Trash,
  UsersThree,
  Wallet,
  Warning,
  X,
} from "@phosphor-icons/react";

export interface IconProps {
  className?: string;
  weight?: "regular" | "fill" | "bold";
}

export function IconHome({ className = "h-5 w-5", weight = "regular" }: IconProps) {
  return <House className={className} weight={weight} aria-hidden="true" />;
}

export function IconBuilding({ className = "h-5 w-5", weight = "regular" }: IconProps) {
  return <Buildings className={className} weight={weight} aria-hidden="true" />;
}

export function IconBrief({ className = "h-5 w-5", weight = "regular" }: IconProps) {
  return <FileText className={className} weight={weight} aria-hidden="true" />;
}

export function IconCheckShield({ className = "h-5 w-5", weight = "regular" }: IconProps) {
  return <ShieldCheck className={className} weight={weight} aria-hidden="true" />;
}

export function IconTasks({ className = "h-5 w-5", weight = "regular" }: IconProps) {
  return <CheckSquare className={className} weight={weight} aria-hidden="true" />;
}

export function IconCaption({ className = "h-5 w-5", weight = "regular" }: IconProps) {
  return <TextAlignLeft className={className} weight={weight} aria-hidden="true" />;
}

export function IconMessage({ className = "h-5 w-5", weight = "regular" }: IconProps) {
  return <ChatCircleText className={className} weight={weight} aria-hidden="true" />;
}

export function IconChart({ className = "h-5 w-5", weight = "regular" }: IconProps) {
  return <ChartBar className={className} weight={weight} aria-hidden="true" />;
}

export function IconHistory({ className = "h-5 w-5", weight = "regular" }: IconProps) {
  return <ClockCounterClockwise className={className} weight={weight} aria-hidden="true" />;
}

export function IconMenu({ className = "h-5 w-5", weight = "regular" }: IconProps) {
  return <List className={className} weight={weight} aria-hidden="true" />;
}

export function IconClose({ className = "h-5 w-5", weight = "regular" }: IconProps) {
  return <X className={className} weight={weight} aria-hidden="true" />;
}

export function IconAlert({ className = "h-5 w-5", weight = "regular" }: IconProps) {
  return <Warning className={className} weight={weight} aria-hidden="true" />;
}

export function IconWallet({ className = "h-5 w-5", weight = "regular" }: IconProps) {
  return <Wallet className={className} weight={weight} aria-hidden="true" />;
}

export function IconUsers({ className = "h-5 w-5", weight = "regular" }: IconProps) {
  return <UsersThree className={className} weight={weight} aria-hidden="true" />;
}

export function IconLayers({ className = "h-5 w-5", weight = "regular" }: IconProps) {
  return <Stack className={className} weight={weight} aria-hidden="true" />;
}

export function IconPanelRight({ className = "h-5 w-5", weight = "regular" }: IconProps) {
  return <SidebarSimple className={className} weight={weight} aria-hidden="true" />;
}

export function IconSidebarCollapse({ className = "h-5 w-5", weight = "regular" }: IconProps) {
  return <Sidebar className={className} weight={weight} aria-hidden="true" />;
}

export function IconCompass({ className = "h-5 w-5", weight = "regular" }: IconProps) {
  return <Compass className={className} weight={weight} aria-hidden="true" />;
}

export function IconImage({ className = "h-5 w-5", weight = "regular" }: IconProps) {
  return <ImageSquare className={className} weight={weight} aria-hidden="true" />;
}

export function IconMic({ className = "h-5 w-5", weight = "regular" }: IconProps) {
  return <Microphone className={className} weight={weight} aria-hidden="true" />;
}

export function IconSend({ className = "h-5 w-5", weight = "regular" }: IconProps) {
  return <PaperPlaneRight className={className} weight={weight} aria-hidden="true" />;
}

export function IconTrash({ className = "h-5 w-5", weight = "regular" }: IconProps) {
  return <Trash className={className} weight={weight} aria-hidden="true" />;
}

export function IconChevronDown({ className = "h-4 w-4", weight = "regular" }: IconProps) {
  return <CaretDown className={className} weight={weight} aria-hidden="true" />;
}

export function IconPlus({ className = "h-4 w-4", weight = "regular" }: IconProps) {
  return <Plus className={className} weight={weight} aria-hidden="true" />;
}

export function IconLock({ className = "h-5 w-5", weight = "regular" }: IconProps) {
  return <LockSimple className={className} weight={weight} aria-hidden="true" />;
}

export function IconCreditCard({ className = "h-5 w-5", weight = "regular" }: IconProps) {
  return <CreditCard className={className} weight={weight} aria-hidden="true" />;
}

export function IconSettings({ className = "h-5 w-5", weight = "regular" }: IconProps) {
  return <GearSix className={className} weight={weight} aria-hidden="true" />;
}

export function IconSearch({ className = "h-4 w-4", weight = "regular" }: IconProps) {
  return <MagnifyingGlass className={className} weight={weight} aria-hidden="true" />;
}

export function IconSort({ className = "h-3.5 w-3.5", weight = "regular" }: IconProps) {
  return <ArrowsDownUp className={className} weight={weight} aria-hidden="true" />;
}

export function IconArrowUp({ className = "h-3.5 w-3.5", weight = "bold" }: IconProps) {
  return <ArrowUp className={className} weight={weight} aria-hidden="true" />;
}

export function IconArrowDown({ className = "h-3.5 w-3.5", weight = "bold" }: IconProps) {
  return <ArrowDown className={className} weight={weight} aria-hidden="true" />;
}

export function IconSliders({ className = "h-4 w-4", weight = "regular" }: IconProps) {
  return <SlidersHorizontal className={className} weight={weight} aria-hidden="true" />;
}

export function IconDownload({ className = "h-4 w-4", weight = "regular" }: IconProps) {
  return <DownloadSimple className={className} weight={weight} aria-hidden="true" />;
}

export function IconCopy({ className = "h-4 w-4", weight = "regular" }: IconProps) {
  return <Copy className={className} weight={weight} aria-hidden="true" />;
}

export function IconPencil({ className = "h-4 w-4", weight = "regular" }: IconProps) {
  return <PencilSimple className={className} weight={weight} aria-hidden="true" />;
}

export function IconCheck({ className = "h-4 w-4", weight = "bold" }: IconProps) {
  return <Check className={className} weight={weight} aria-hidden="true" />;
}

export function IconKanban({ className = "h-4 w-4", weight = "regular" }: IconProps) {
  return <Kanban className={className} weight={weight} aria-hidden="true" />;
}

export function IconCalendar({ className = "h-4 w-4", weight = "regular" }: IconProps) {
  return <CalendarBlank className={className} weight={weight} aria-hidden="true" />;
}

export function IconReceipt({ className = "h-4 w-4", weight = "regular" }: IconProps) {
  return <Receipt className={className} weight={weight} aria-hidden="true" />;
}

export function IconTag({ className = "h-4 w-4", weight = "regular" }: IconProps) {
  return <Tag className={className} weight={weight} aria-hidden="true" />;
}

export function IconPalette({ className = "h-4 w-4", weight = "regular" }: IconProps) {
  return <Palette className={className} weight={weight} aria-hidden="true" />;
}

export function IconGlobe({ className = "h-4 w-4", weight = "regular" }: IconProps) {
  return <Globe className={className} weight={weight} aria-hidden="true" />;
}

export function IconQrCode({ className = "h-4 w-4", weight = "regular" }: IconProps) {
  return <QrCode className={className} weight={weight} aria-hidden="true" />;
}

export function IconPlug({ className = "h-4 w-4", weight = "regular" }: IconProps) {
  return <PlugsConnected className={className} weight={weight} aria-hidden="true" />;
}

export function IconPrinter({ className = "h-4 w-4", weight = "regular" }: IconProps) {
  return <Printer className={className} weight={weight} aria-hidden="true" />;
}

export function IconCode({ className = "h-4 w-4", weight = "regular" }: IconProps) {
  return <Code className={className} weight={weight} aria-hidden="true" />;
}

export function IconDragHandle({ className = "h-4 w-4", weight = "regular" }: IconProps) {
  return <DotsSixVertical className={className} weight={weight} aria-hidden="true" />;
}
