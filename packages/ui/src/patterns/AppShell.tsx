import type { ReactNode } from "react";
import { NavLink } from "react-router";
import { cn } from "../lib/utils";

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

/** The frame of every page. Navigation appears only when there is more than one place to go. */
export const AppShell = ({ name, navigation, account, children }: IAppShellProps) => (
  <div className="flex min-h-dvh flex-col">
    <a
      href="#main"
      className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:m-2 focus:rounded-md focus:bg-background focus:p-2"
    >
      Skip to content
    </a>
    <header className="sticky top-0 z-10 border-b bg-background">
      <div className="mx-auto flex h-14 max-w-5xl items-center gap-6 px-4">
        <span className="shrink-0 text-sm font-semibold">{name}</span>
        {navigation.length > 1 && (
          <nav aria-label="Main" className="flex h-full min-w-0 gap-4 overflow-x-auto">
            {navigation.map((item) => (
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
        )}
        <div className="ml-auto shrink-0">{account}</div>
      </div>
    </header>
    <main id="main" className="mx-auto w-full max-w-5xl flex-1 px-4 py-8">
      {children}
    </main>
  </div>
);
