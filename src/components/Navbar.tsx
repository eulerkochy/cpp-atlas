"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, type ComponentType, type ReactNode } from "react";
import {
  BookOpen,
  CalendarClock,
  Clock,
  FileText,
  Hammer,
  HelpCircle,
  Info,
  Layers,
  Library,
  Map,
  Menu,
  Search,
} from "lucide-react";
import { NotebookLmIcon } from "@/components/AiBrandIcons";
import { LogoMark } from "@/components/LogoMark";
import { useProgress } from "@/components/ProgressProvider";
import { useSearchShortcutLabel } from "@/components/SearchShortcutHint";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import {
  NavigationMenu,
  NavigationMenuContent,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
  NavigationMenuTrigger,
} from "@/components/ui/navigation-menu";
import { Separator } from "@/components/ui/separator";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { AUTHOR } from "@/lib/site";
import { cn } from "@/lib/utils";
import { openGlobalSearch } from "./CommandPalette";

interface NavLinkConfig {
  href: string;
  label: string;
  icon: ComponentType<{ className?: string }>;
}

interface NavMenuItemConfig extends NavLinkConfig {
  description: string;
  badge?: string;
  badgeTone?: "sun" | "wash";
}

const PRIMARY_LINKS: NavLinkConfig[] = [
  { href: "/maps", label: "Atlas", icon: Map },
  { href: "/build", label: "Build", icon: Hammer },
  { href: "/topics", label: "Topics", icon: BookOpen },
  { href: "/w/cpp", label: "Reference", icon: Library },
];

const PRACTICE_ITEMS: NavMenuItemConfig[] = [
  {
    href: "/quiz",
    label: "Quiz Arena",
    description: "Standard-citing traps & UB drills",
    icon: HelpCircle,
  },
  {
    href: "/review",
    label: "Review",
    description: "Missed questions, back after 1, 3 and 7 days",
    icon: CalendarClock,
  },
  {
    href: "/scroll",
    label: "Scroll",
    description: "Bite-sized vertical C++ flashcards",
    icon: Layers,
  },
  {
    href: "/standards",
    label: "C++11–26",
    description: "Standard evolution & feature matrix",
    icon: Clock,
    badge: "Timeline",
    badgeTone: "wash",
  },
  {
    href: "/notes",
    label: "Field Notes",
    description: "Engineering essays on C++ & the grader",
    icon: FileText,
  },
  {
    href: "/notebook",
    label: "NotebookLM",
    description: "Export study packs & audio overviews",
    icon: NotebookLmIcon,
  },
];

const STUDY_LINK = { href: "/study", label: "Study" };
const ABOUT_LINK = { href: "/about", label: "About" };

const ALL_ACTIVE_CANDIDATES = [
  ...PRIMARY_LINKS,
  ...PRACTICE_ITEMS,
  STUDY_LINK,
  ABOUT_LINK,
];

function GitHubIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={cn("size-4 shrink-0", className)}
    >
      <path d="M12 2C6.475 2 2 6.475 2 12a10.002 10.002 0 0 0 6.838 9.488c.5.087.687-.213.687-.476 0-.237-.013-1.024-.013-1.862-2.512.463-3.162-.612-3.362-1.175-.113-.287-.6-1.175-1.025-1.412-.35-.188-.85-.65-.013-.663.788-.012 1.35.725 1.538 1.025.9 1.512 2.337 1.087 2.912.825.088-.65.35-1.088.638-1.338-2.225-.25-4.55-1.112-4.55-4.937 0-1.088.387-1.988 1.025-2.688-.1-.25-.45-1.275.1-2.65 0 0 .837-.262 2.75 1.025a9.42 9.42 0 0 1 2.5-.337c.85 0 1.7.112 2.5.337 1.912-1.3 2.75-1.025 2.75-1.025.55 1.375.2 2.4.1 2.65.637.7 1.025 1.588 1.025 2.688 0 3.837-2.338 4.687-4.563 4.937.363.313.675.913.675 1.85 0 1.338-.012 2.413-.012 2.75 0 .263.187.575.687.475A10.004 10.004 0 0 0 22 12c0-5.525-4.475-10-10-10Z" />
    </svg>
  );
}

function getActiveNavHref(pathname: string): string | undefined {
  if (pathname === "/") return "/";
  return ALL_ACTIVE_CANDIDATES.find((item) =>
    item.href === "/w/cpp"
      ? pathname === "/w" ||
        pathname.startsWith("/w/") ||
        pathname === "/explore" ||
        pathname.startsWith("/explore/")
      : pathname === item.href || pathname.startsWith(`${item.href}/`)
  )?.href;
}

function pillItemClass(isActive: boolean, extra?: string) {
  return cn(
    "inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-full px-2.5 lg:px-3 text-[0.875rem] whitespace-nowrap transition-colors outline-none",
    isActive
      ? "bg-sun text-ink font-medium hover:bg-sun focus:bg-sun data-popup-open:bg-sun data-popup-open:hover:bg-sun data-open:bg-sun data-open:hover:bg-sun data-open:focus:bg-sun"
      : "bg-transparent text-ink-soft font-normal hover:bg-ink/5 hover:text-ink focus:bg-ink/5 focus:text-ink data-popup-open:bg-ink/5 data-popup-open:text-ink data-popup-open:hover:bg-ink/5 data-open:bg-ink/5 data-open:text-ink data-open:hover:bg-ink/5 data-open:focus:bg-ink/5",
    extra
  );
}

function MenuCardLink({
  item,
  isActive,
}: {
  item: NavMenuItemConfig;
  isActive: boolean;
}) {
  const Icon = item.icon;
  return (
    <NavigationMenuLink
      render={
        <Link href={item.href} aria-current={isActive ? "page" : undefined} />
      }
      className={cn(
        "flex flex-col items-start gap-1 rounded-xl p-2.5 text-left transition-colors",
        isActive
          ? "bg-sun-wash/80 text-ink hover:bg-sun-wash focus:bg-sun-wash"
          : "hover:bg-ink/5 focus:bg-ink/5"
      )}
    >
      <div className="flex w-full items-center gap-1.5 text-xs font-semibold text-ink">
        <Icon className="size-3.5 shrink-0 text-ink-soft" />
        <span>{item.label}</span>
        {item.badge ? (
          <Badge
            className={cn(
              "ml-auto h-4 px-1.5 text-[10px] font-medium",
              item.badgeTone === "sun"
                ? "bg-sun text-[color:var(--on-sun)]"
                : "bg-sun-wash text-ink"
            )}
          >
            {item.badge}
          </Badge>
        ) : null}
      </div>
      <p className="text-[11px] leading-snug text-ink-soft">
        {item.description}
      </p>
    </NavigationMenuLink>
  );
}

function NavLinksStatic({
  active,
  studyCount = 0,
}: {
  active?: string;
  studyCount?: number;
}) {
  const practiceActive = PRACTICE_ITEMS.some((item) => item.href === active);
  const studyActive = active === STUDY_LINK.href;

  return (
    <NavigationMenu align="start" className="flex-none">
      <NavigationMenuList className="gap-0.5">
        {PRIMARY_LINKS.map((item) => {
          const isActive = active === item.href;
          return (
            <NavigationMenuItem key={item.href}>
              <NavigationMenuLink
                render={
                  <Link
                    href={item.href}
                    aria-current={isActive ? "page" : undefined}
                  />
                }
                className={pillItemClass(isActive)}
              >
                <span>{item.label}</span>
              </NavigationMenuLink>
            </NavigationMenuItem>
          );
        })}

        <NavigationMenuItem>
          <NavigationMenuTrigger className={pillItemClass(practiceActive)}>
            Practice
          </NavigationMenuTrigger>
          <NavigationMenuContent className="w-[430px] max-w-[calc(100vw-2rem)] p-2">
            <div className="grid grid-cols-2 gap-1">
              {PRACTICE_ITEMS.map((item) => (
                <MenuCardLink
                  key={item.href}
                  item={item}
                  isActive={active === item.href}
                />
              ))}
            </div>
          </NavigationMenuContent>
        </NavigationMenuItem>

        <NavigationMenuItem>
          <NavigationMenuLink
            render={
              <Link
                href={STUDY_LINK.href}
                aria-current={studyActive ? "page" : undefined}
              />
            }
            className={pillItemClass(studyActive)}
          >
            <span>{STUDY_LINK.label}</span>
            {studyCount > 0 ? (
              <Badge
                aria-label={`${studyCount} saved or completed`}
                className={cn(
                  "h-4 min-w-4 px-1 text-[10px] font-medium tabular-nums",
                  studyActive
                    ? "bg-paper-raised/85 text-ink"
                    : "bg-sun-wash text-ink"
                )}
              >
                {studyCount}
              </Badge>
            ) : null}
          </NavigationMenuLink>
        </NavigationMenuItem>
      </NavigationMenuList>
    </NavigationMenu>
  );
}

function useStudyCount(): number {
  const { hydrated, completedTopics, bookmarkedTopics, bookmarkedPages } =
    useProgress();
  return hydrated
    ? completedTopics.length + bookmarkedTopics.length + bookmarkedPages.length
    : 0;
}

function NavLinks() {
  const pathname = usePathname();
  const studyCount = useStudyCount();
  return (
    <NavLinksStatic
      active={getActiveNavHref(pathname)}
      studyCount={studyCount}
    />
  );
}

function NavSearchButton() {
  const shortcut = useSearchShortcutLabel();

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <button
            type="button"
            onClick={openGlobalSearch}
            aria-label="Search C++ and C reference"
            aria-keyshortcuts="Meta+K Control+K Slash"
            className="inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-2.5 text-ink-soft transition-colors hover:bg-ink/5 hover:text-ink"
          />
        }
      >
        <Search className="size-4" aria-hidden />
        <Kbd className="pointer-coarse:hidden h-5 rounded-md border border-line bg-paper px-1.5 font-mono text-[10px] font-medium text-ink-faint">
          {shortcut}
        </Kbd>
      </TooltipTrigger>
      <TooltipContent side="bottom" sideOffset={8}>
        Search C++ &amp; C reference
      </TooltipContent>
    </Tooltip>
  );
}

function NavGitHubLink() {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <a
            href={AUTHOR.repoUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="C++ Atlas on GitHub"
            className="inline-flex size-9 shrink-0 items-center justify-center rounded-full text-ink-soft transition-colors hover:bg-ink/5 hover:text-ink"
          />
        }
      >
        <GitHubIcon className="size-4" />
      </TooltipTrigger>
      <TooltipContent side="bottom" sideOffset={8}>
        Open source on GitHub
      </TooltipContent>
    </Tooltip>
  );
}

function MobileSheetLink({
  href,
  label,
  isActive,
  icon,
  badge,
  external = false,
}: {
  href: string;
  label: string;
  isActive: boolean;
  icon?: ReactNode;
  badge?: string | number;
  external?: boolean;
}) {
  const linkClass = cn(
    buttonVariants({ variant: "ghost" }),
    "justify-start gap-2 rounded-full",
    isActive && "bg-sun text-ink font-medium hover:bg-sun"
  );

  return (
    <SheetClose
      render={
        external ? (
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className={linkClass}
          />
        ) : (
          <Link
            href={href}
            aria-current={isActive ? "page" : undefined}
            className={linkClass}
          />
        )
      }
    >
      {icon}
      <span>{label}</span>
      {badge !== undefined ? (
        <Badge
          className={cn(
            "ml-auto h-4 px-1.5 text-[10px] font-medium tabular-nums",
            isActive ? "bg-paper-raised/85 text-ink" : "bg-sun-wash text-ink"
          )}
        >
          {badge}
        </Badge>
      ) : null}
    </SheetClose>
  );
}

function MobileSheetLinksStatic({
  active,
  studyCount = 0,
}: {
  active?: string;
  studyCount?: number;
}) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <MobileSheetLink href="/" label="Home" isActive={active === "/"} />
        {PRIMARY_LINKS.map((item) => {
          const Icon = item.icon;
          return (
            <MobileSheetLink
              key={item.href}
              href={item.href}
              label={item.label}
              isActive={active === item.href}
              icon={<Icon className="size-4" />}
            />
          );
        })}
        <MobileSheetLink
          href={STUDY_LINK.href}
          label={STUDY_LINK.label}
          isActive={active === STUDY_LINK.href}
          badge={studyCount > 0 ? studyCount : undefined}
        />
      </div>

      <Separator className="bg-line" />

      <div className="flex flex-col gap-1">
        <div className="px-3 pb-0.5 text-[11px] font-medium text-ink-faint">
          Practice
        </div>
        {PRACTICE_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <MobileSheetLink
              key={item.href}
              href={item.href}
              label={item.label}
              isActive={active === item.href}
              icon={<Icon className="size-4" />}
              badge={item.badge}
            />
          );
        })}
      </div>

      <Separator className="bg-line" />

      <div className="flex flex-col gap-1">
        <div className="px-3 pb-0.5 text-[11px] font-medium text-ink-faint">
          Project
        </div>
        <MobileSheetLink
          href={ABOUT_LINK.href}
          label={ABOUT_LINK.label}
          isActive={active === ABOUT_LINK.href}
          icon={<Info className="size-4" aria-hidden />}
        />
        <MobileSheetLink
          href={AUTHOR.repoUrl}
          label="GitHub"
          isActive={false}
          icon={<GitHubIcon className="size-4" />}
          external
        />
      </div>
    </div>
  );
}

function MobileSheetLinks() {
  const pathname = usePathname();
  const studyCount = useStudyCount();
  return (
    <MobileSheetLinksStatic
      active={getActiveNavHref(pathname)}
      studyCount={studyCount}
    />
  );
}

/** The floating pill, centred at the top. */
export function Navbar() {
  return (
    <header className="pointer-events-none fixed inset-x-0 top-3 z-40 flex justify-center px-4 sm:top-4">
      <nav
        aria-label="Main"
        className="pointer-events-auto flex h-12 items-center gap-0.5 rounded-full border border-line bg-[var(--nav-glass)] px-1.5 shadow-[0_6px_24px_-12px_rgb(0_0_0/0.25)] backdrop-blur-xl backdrop-saturate-150"
      >
        <Link
          href="/"
          className="mr-1 inline-flex h-9 items-center gap-2 rounded-full pr-3 pl-1.5 transition-colors hover:bg-ink/5"
        >
          <LogoMark className="size-6 shrink-0" />
          <span className="font-display text-[1.05rem] font-medium tracking-[-0.02em] whitespace-nowrap text-ink">
            C++ Atlas
          </span>
        </Link>

        <div className="hidden items-center gap-0.5 md:flex">
          <Suspense fallback={<NavLinksStatic />}>
            <NavLinks />
          </Suspense>
          <Separator
            orientation="vertical"
            className="mx-1 h-5 self-center bg-line"
          />
          <NavSearchButton />
          <NavGitHubLink />
          <Tooltip>
            <TooltipTrigger render={<span className="inline-flex" />}>
              <ThemeToggle />
            </TooltipTrigger>
            <TooltipContent side="bottom" sideOffset={8}>
              Switch theme
            </TooltipContent>
          </Tooltip>
        </div>

        <div className="flex items-center md:hidden">
          <button
            type="button"
            onClick={openGlobalSearch}
            aria-label="Search C++ and C reference"
            aria-keyshortcuts="Meta+K Control+K"
            className="inline-flex size-9 cursor-pointer items-center justify-center rounded-full text-ink-soft transition-colors hover:bg-ink/5 hover:text-ink"
          >
            <Search className="size-4" aria-hidden />
          </button>
          <ThemeToggle />
          <Sheet>
            <SheetTrigger
              render={
                <button
                  type="button"
                  aria-label="Open menu"
                  className="inline-flex size-9 cursor-pointer items-center justify-center rounded-full text-ink-soft transition-colors hover:bg-ink/5 hover:text-ink"
                />
              }
            >
              <Menu className="size-4" aria-hidden />
            </SheetTrigger>
            <SheetContent side="right" className="w-72 border-line bg-paper">
              <SheetHeader>
                <SheetTitle className="font-display text-lg font-medium text-ink">
                  C++ Atlas
                </SheetTitle>
              </SheetHeader>
              <div className="flex flex-col gap-1.5 overflow-y-auto px-4 pt-2 pb-6">
                <Suspense fallback={<MobileSheetLinksStatic />}>
                  <MobileSheetLinks />
                </Suspense>
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </nav>
    </header>
  );
}
