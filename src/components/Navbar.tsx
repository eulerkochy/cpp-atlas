"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";
import {
  CalendarClock,
  BookOpen,
  Clock,
  Hammer,
  HelpCircle,
  Layers,
  Library,
  LogOut,
  Map,
  Menu,
  Search,
  type LucideIcon,
} from "lucide-react";
import { GoogleIcon, NotebookLmIcon } from "@/components/AiBrandIcons";
import { useGoogleNotebook } from "@/components/GoogleNotebookProvider";
import { LogoMark } from "@/components/LogoMark";
import { useProgress } from "@/components/ProgressProvider";
import { useSearchShortcutLabel } from "@/components/SearchShortcutHint";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Avatar, AvatarBadge, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
import { cn } from "@/lib/utils";
import { openGlobalSearch } from "./CommandPalette";

interface NavMenuItemConfig {
  href: string;
  label: string;
  description: string;
  icon: LucideIcon;
  badge?: string;
  badgeTone?: "sun" | "wash";
}

const LEARN_ITEMS: NavMenuItemConfig[] = [
  {
    href: "/topics",
    label: "Topics",
    description: "Deep-dive guides with interactive debuggers",
    icon: BookOpen,
  },
  {
    href: "/w/cpp",
    label: "Reference",
    description: "Full C++ & C cppreference library",
    icon: Library,
  },
  {
    href: "/maps",
    label: "Maps",
    description: "Memory models, world atlas & mind maps",
    icon: Map,
  },
  {
    href: "/standards",
    label: "C++11–26",
    description: "Standard evolution & feature matrix",
    icon: Clock,
    badge: "Timeline",
    badgeTone: "wash",
  },
];

const PRACTICE_ITEMS: NavMenuItemConfig[] = [
  {
    href: "/build",
    label: "Build",
    description: "Build vector, chess, allocators, coroutines & senders",
    icon: Hammer,
    badge: "New",
    badgeTone: "sun",
  },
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
];

const NOTEBOOK_LINK = { href: "/notebook", label: "NotebookLM" };
const STUDY_LINK = { href: "/study", label: "Study" };

const ALL_ACTIVE_CANDIDATES = [
  ...LEARN_ITEMS,
  ...PRACTICE_ITEMS,
  NOTEBOOK_LINK,
  STUDY_LINK,
];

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
    "inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-full px-3 text-[0.875rem] whitespace-nowrap transition-colors outline-none",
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
        <Icon className="size-3.5 shrink-0 text-ink-soft" aria-hidden />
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
  const learnActive = LEARN_ITEMS.some((item) => item.href === active);
  const practiceActive = PRACTICE_ITEMS.some((item) => item.href === active);
  const notebookActive = active === NOTEBOOK_LINK.href;
  const studyActive = active === STUDY_LINK.href;

  return (
    <NavigationMenu align="start" className="flex-none">
      <NavigationMenuList className="gap-0.5">
        <NavigationMenuItem>
          <NavigationMenuTrigger className={pillItemClass(learnActive)}>
            Learn
          </NavigationMenuTrigger>
          <NavigationMenuContent className="w-[430px] max-w-[calc(100vw-2rem)] p-2">
            <div className="grid grid-cols-2 gap-1">
              {LEARN_ITEMS.map((item) => (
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
          <NavigationMenuTrigger className={pillItemClass(practiceActive)}>
            Practice
          </NavigationMenuTrigger>
          <NavigationMenuContent className="w-[290px] max-w-[calc(100vw-2rem)] p-2">
            <div className="flex flex-col gap-0.5">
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
                href={NOTEBOOK_LINK.href}
                aria-current={notebookActive ? "page" : undefined}
              />
            }
            className={pillItemClass(notebookActive)}
          >
            <NotebookLmIcon className="size-3.5" />
            <span>{NOTEBOOK_LINK.label}</span>
          </NavigationMenuLink>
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

function NavGoogleAuth() {
  const { loading, configured, connected, user, signIn, signOut } =
    useGoogleNotebook();
  const studyCount = useStudyCount();

  if (loading || !configured) return null;

  if (connected && user) {
    const firstName = user.name.split(/\s+/)[0] || user.email.split("@")[0];
    const initial = (user.name[0] || user.email[0] || "G").toUpperCase();

    return (
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label={`Account menu for ${user.name}`}
          title={`NotebookLM connected as ${user.email}`}
          className="inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors outline-none hover:bg-ink/5"
        >
          <Avatar size="sm" className="size-7 overflow-visible">
            {user.picture ? (
              <AvatarImage
                src={user.picture}
                alt={user.name}
                referrerPolicy="no-referrer"
              />
            ) : null}
            <AvatarFallback className="bg-sun-wash text-[11px] font-semibold text-ink">
              {initial}
            </AvatarFallback>
            <AvatarBadge className="size-2 bg-[color:var(--right)] ring-2 ring-paper-raised" />
          </Avatar>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          sideOffset={10}
          className="w-60 rounded-2xl border border-line bg-paper-raised p-1.5 text-ink-body shadow-[var(--shadow-float)] ring-0"
        >
          <div className="px-2.5 py-2">
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-xs font-semibold text-ink">
                {firstName}
              </span>
              <Badge className="h-4 bg-right-wash px-1.5 text-[10px] font-medium text-[color:var(--right)]">
                Connected
              </Badge>
            </div>
            <div className="mt-0.5 truncate text-[11px] text-ink-faint">
              {user.email}
            </div>
          </div>
          <DropdownMenuSeparator className="my-1 bg-line" />
          <DropdownMenuItem
            render={<Link href="/notebook" />}
            className="cursor-pointer rounded-xl px-2.5 py-2 text-xs text-ink focus:bg-ink/5 focus:text-ink"
          >
            <NotebookLmIcon className="size-3.5" />
            <span>NotebookLM Studio</span>
          </DropdownMenuItem>
          <DropdownMenuItem
            render={<Link href="/study" />}
            className="cursor-pointer justify-between rounded-xl px-2.5 py-2 text-xs text-ink focus:bg-ink/5 focus:text-ink"
          >
            <span>Study Desk</span>
            {studyCount > 0 ? (
              <Badge className="h-4 min-w-4 bg-sun-wash px-1 text-[10px] font-medium tabular-nums text-ink">
                {studyCount}
              </Badge>
            ) : null}
          </DropdownMenuItem>
          <DropdownMenuSeparator className="my-1 bg-line" />
          <DropdownMenuItem
            variant="destructive"
            onClick={() => void signOut()}
            className="cursor-pointer rounded-xl px-2.5 py-2 text-xs"
          >
            <LogOut className="size-3.5" />
            <span>Disconnect Google</span>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    );
  }

  return (
    <button
      type="button"
      onClick={() => signIn()}
      title="Sign in with Google to connect NotebookLM"
      className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-line-strong bg-paper-raised/80 px-2.5 text-xs font-medium text-ink transition-colors hover:bg-paper-raised"
    >
      <GoogleIcon className="size-3.5" />
      <span>Sign in</span>
    </button>
  );
}

function MobileGoogleAuth() {
  const { loading, configured, connected, user, signIn, signOut } =
    useGoogleNotebook();
  if (loading || !configured) return null;

  if (connected && user) {
    return (
      <div className="mt-2 space-y-2 border-t border-line pt-3 text-xs">
        <div className="px-2">
          <div className="truncate font-medium text-ink">{user.name}</div>
          <div className="truncate text-[11px] text-ink-faint">{user.email}</div>
        </div>
        <SheetClose
          render={
            <button
              type="button"
              onClick={() => void signOut()}
              className={cn(
                buttonVariants({ variant: "ghost", size: "sm" }),
                "w-full cursor-pointer justify-start rounded-full text-ink-soft"
              )}
            />
          }
        >
          Disconnect Google NotebookLM
        </SheetClose>
      </div>
    );
  }

  return (
    <div className="mt-2 border-t border-line pt-3">
      <SheetClose
        render={
          <button
            type="button"
            onClick={() => signIn()}
            className={cn(
              buttonVariants({ variant: "outline", size: "sm" }),
              "w-full cursor-pointer justify-start gap-2 rounded-full"
            )}
          />
        }
      >
        <GoogleIcon className="size-3.5" />
        <span>Sign in with Google</span>
      </SheetClose>
    </div>
  );
}

function MobileSheetLink({
  href,
  label,
  isActive,
  icon,
  badge,
}: {
  href: string;
  label: string;
  isActive: boolean;
  icon?: React.ReactNode;
  badge?: string | number;
}) {
  return (
    <SheetClose
      render={
        <Link
          href={href}
          aria-current={isActive ? "page" : undefined}
          className={cn(
            buttonVariants({ variant: "ghost" }),
            "justify-start gap-2 rounded-full",
            isActive && "bg-sun text-ink font-medium hover:bg-sun"
          )}
        />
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
        <MobileSheetLink
          href="/"
          label="Home"
          isActive={active === "/"}
        />
      </div>

      <Separator className="bg-line" />

      <div className="flex flex-col gap-1">
        <div className="px-3 pb-0.5 text-[11px] font-medium text-ink-faint">
          Learn
        </div>
        {LEARN_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <MobileSheetLink
              key={item.href}
              href={item.href}
              label={item.label}
              isActive={active === item.href}
              icon={<Icon className="size-4" aria-hidden />}
            />
          );
        })}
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
              icon={<Icon className="size-4" aria-hidden />}
              badge={item.badge}
            />
          );
        })}
      </div>

      <Separator className="bg-line" />

      <div className="flex flex-col gap-1">
        <div className="px-3 pb-0.5 text-[11px] font-medium text-ink-faint">
          Workspace
        </div>
        <MobileSheetLink
          href={NOTEBOOK_LINK.href}
          label={NOTEBOOK_LINK.label}
          isActive={active === NOTEBOOK_LINK.href}
          icon={<NotebookLmIcon className="size-4" />}
        />
        <MobileSheetLink
          href={STUDY_LINK.href}
          label={STUDY_LINK.label}
          isActive={active === STUDY_LINK.href}
          badge={studyCount > 0 ? studyCount : undefined}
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
          <NavGoogleAuth />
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
                <MobileGoogleAuth />
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </nav>
    </header>
  );
}
