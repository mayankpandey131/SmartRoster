
"use client";

import { useEffect, useState } from "react";
import { UserButton, useClerk } from "@clerk/nextjs";
import Link from "next/link";
import { usePathname } from "next/navigation";

type UserRole = "admin" | "pod_lead" | "employee";

const menuItems: Record<
  UserRole,
  { name: string; href: string }[]
> = {
  admin: [
    { name: "Dashboard", href: "/" },
    { name: "Employees", href: "/employees" },
    { name: "Pods", href: "/pods" },
    { name: "Brands", href: "/brands" },
    { name: "Processes", href: "/processes" },
    { name: "Assignments", href: "/assignments" },
    { name: "Leaves", href: "/leaves" },
    { name: "Roster", href: "/rosters" },
    { name: "Settings", href: "/settings" },
  ],

  pod_lead: [
    { name: "Dashboard", href: "/" },
    { name: "Employees", href: "/employees" },
    { name: "Leaves", href: "/leaves" },
    { name: "Roster", href: "/rosters" },
  ],

  employee: [
    { name: "Dashboard", href: "/" },
    { name: "Leaves", href: "/leaves" },
    { name: "Roster", href: "/rosters" },
  ],
};

const roleLabels: Record<UserRole, string> = {
  admin: "Administrator",
  pod_lead: "Pod Lead",
  employee: "Employee",
};

export default function Sidebar() {
  const pathname = usePathname();
  const { signOut } = useClerk();

  const [role, setRole] = useState<UserRole | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Fetch role from database through our API
  useEffect(() => {
    let isMounted = true;

    async function fetchRole() {
      try {
        setIsLoading(true);

        const response = await fetch("/api/me/role", {
          method: "GET",
          cache: "no-store",
          credentials: "include",
        });

        if (!response.ok) {
          if (isMounted) setRole(null);
          return;
        }

        const result = await response.json();

        if (isMounted && result.success) {
          setRole(result.role as UserRole);
        }
      } catch (error) {
        console.error("Sidebar role fetch error:", error);

        if (isMounted) {
          setRole(null);
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    }

    // No need to fetch on authentication pages
    if (
      pathname.startsWith("/sign-in") ||
      pathname.startsWith("/sign-up")
    ) {
      setIsLoading(false);
    } else {
      fetchRole();
    }

    return () => {
      isMounted = false;
    };
  }, [pathname]);

  // Hide sidebar on authentication pages
  if (
    pathname.startsWith("/sign-in") ||
    pathname.startsWith("/sign-up")
  ) {
    return null;
  }

  const items = role ? menuItems[role] ?? [] : [];

  const handleSignOut = async () => {
    await signOut({
      redirectUrl: "/sign-in",
    });
  };

  return (
    <aside className="flex min-h-screen w-64 shrink-0 flex-col bg-slate-950 p-5 text-white">

      {/* Application Logo */}
      <h1 className="text-2xl font-bold">
        SmartRoster
      </h1>

      <p className="mb-10 mt-1 text-sm text-slate-400">
        Workforce Management
      </p>

      {/* Navigation Menu */}
      <nav className="flex-1 space-y-2">
        {!isLoading &&
          items.map((item) => {
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname === item.href ||
                  pathname.startsWith(`${item.href}/`);

            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`block rounded-lg px-4 py-3 text-sm font-medium transition ${
                  active
                    ? "bg-blue-600 text-white"
                    : "text-slate-300 hover:bg-slate-800 hover:text-white"
                }`}
              >
                {item.name}
              </Link>
            );
          })}
      </nav>

      {/* User Profile Section */}
      <div className="mt-8 border-t border-slate-700 pt-5">

        <div className="mb-4 flex items-center gap-3">
          <UserButton />

          <div className="text-sm">
            <p className="font-medium text-white">
              My Account
            </p>

            <p className="text-xs text-slate-400">
              {isLoading
                ? "Loading..."
                : role
                  ? roleLabels[role]
                  : "Role not assigned"}
            </p>
          </div>
        </div>

        {/* Sign Out Button */}
        <button
          type="button"
          onClick={handleSignOut}
          className="w-full rounded-lg bg-red-600 px-4 py-3 text-sm font-medium text-white transition hover:bg-red-700"
        >
          Sign Out
        </button>

      </div>
    </aside>
  );
}
