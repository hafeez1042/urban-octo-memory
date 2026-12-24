import { useEffect, useRef, type ReactNode } from "react";
import { NavLink, useLocation } from "react-router";
import { cn } from "../lib/utils";
import { ErrorBoundary } from "./ErrorBoundary";

export interface INavItem {
  to: string;
  label: string;
}

export interface IAppShellProps {
  name: string;
  navigation: INavItem[];
  account?: ReactNode;
  children: ReactNode;
}

/** On a phone the links have a row of their own, which scrolls to the page you are on. */
const Navigation = ({ items }: { items: INavItem[] }) => {
  const nav = useRef<HTMLElement>(null);
  const { pathname } = useLocation();
  useEffect(() => {
    const row = nav.current;
    const link = row?.querySelector<HTMLElement>("[aria-current]");
    // Not scrollIntoView: in some browsers the Tab key goes on from there, past "Skip to content".
    if (row && link) row.scrollLeft = link.offsetLeft - (row.clientWidth - link.offsetWidth) / 2;
  }, [pathname]);

  return (
    <nav
      ref={nav}
      aria-label="Main"
      className="relative flex h-14 min-w-0 gap-4 overflow-x-auto max-sm:order-last max-sm:h-10 max-sm:w-full"
    >
      {items.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          className={({ isActive }) =>
            cn(
              "flex items-center border-y-2 border-transparent text-sm whitespace-nowrap text-muted-foreground hover:text-foreground",
              isActive && "border-b-primary text-foreground",
            )
          }
        >
          {item.label}
        </NavLink>
      ))}
    </nav>
  );
};

/** The frame of every page. Navigation appears only when there is more than one place to go. */
export const AppShell = ({ name, navigation, account, children }: IAppShellProps) => {
  const { pathname } = useLocation();
  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:m-2 focus:rounded-md focus:bg-background focus:p-2"
      >
        Skip to content
      </a>
      <header className="sticky top-0 z-10 border-b bg-background">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-6 px-4 sm:flex-nowrap">
          <span className="min-w-0 shrink-9999 truncate py-4 text-sm leading-6 font-semibold max-sm:flex-1 max-sm:pb-2">
            {name}
          </span>
          {navigation.length > 1 && <Navigation items={navigation} />}
          <div className="ml-auto shrink-0">{account}</div>
        </div>
      </header>
      <main id="main" className="mx-auto w-full max-w-5xl flex-1 px-4 py-8">
        <ErrorBoundary key={pathname}>{children}</ErrorBoundary>
      </main>
    </div>
  );
};
