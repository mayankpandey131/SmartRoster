
import { Suspense } from "react";
import type { ReactNode } from "react";
import Link from "next/link";
import { connection } from "next/server";

import { prisma } from "@/lib/prisma";
import { getCurrentUserContext } from "@/lib/authorization";

// Format date for dashboard
function formatDate(date: Date) {
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

// Day names used by OperatingRule
const dayNames = [
  "SUNDAY",
  "MONDAY",
  "TUESDAY",
  "WEDNESDAY",
  "THURSDAY",
  "FRIDAY",
  "SATURDAY",
] as const;

// Convert date into YYYY-MM-DD
function getDateKey(date: Date) {
  return date.toISOString().slice(0, 10);
}

// Calculate coverage for a generated roster
async function getRosterCoverage(roster: {
  id: string;
  month: number;
  year: number;
  generatedAt: Date | null;
}) {
  if (!roster.generatedAt) {
    return null;
  }

  const monthStart = new Date(
    Date.UTC(roster.year, roster.month - 1, 1)
  );

  const monthEnd = new Date(
    Date.UTC(roster.year, roster.month, 0)
  );

  const [rules, holidays, assignments] = await Promise.all([
    prisma.operatingRule.findMany({
      include: {
        brand: {
          select: {
            name: true,
          },
        },
        process: {
          select: {
            name: true,
          },
        },
      },
    }),

    prisma.holiday.findMany({
      where: {
        date: {
          gte: monthStart,
          lte: monthEnd,
        },
      },
    }),

    prisma.rosterAssignment.findMany({
      where: {
        rosterId: roster.id,
      },
      select: {
        date: true,
        brandId: true,
        processId: true,
      },
    }),
  ]);

  const holidayDates = new Set(
    holidays.map((holiday) => getDateKey(holiday.date))
  );

  // Count assignments date-wise, brand-wise and process-wise
  const assignmentCounts = new Map<string, number>();

  for (const assignment of assignments) {
    const key = [
      getDateKey(assignment.date),
      assignment.brandId,
      assignment.processId,
    ].join("_");

    assignmentCounts.set(
      key,
      (assignmentCounts.get(key) || 0) + 1
    );
  }

  const gaps: {
    date: string;
    brand: string;
    process: string;
    required: number;
    assigned: number;
    missing: number;
  }[] = [];

  let checkedRequirements = 0;

  // Check every date of the selected roster month
  for (
    let current = new Date(monthStart);
    current <= monthEnd;
    current.setUTCDate(current.getUTCDate() + 1)
  ) {
    const date = new Date(current);

    const dateKey = getDateKey(date);
    const dayOfWeek = dayNames[date.getUTCDay()];
    const isHoliday = holidayDates.has(dateKey);

    for (const rule of rules) {
      // Only apply the rule for its configured weekday
      if (rule.dayOfWeek !== dayOfWeek) {
        continue;
      }

      if (!rule.isOperating) {
        continue;
      }

      if (isHoliday && !rule.operatesOnHolidays) {
        continue;
      }

      if (rule.minimumStaff <= 0) {
        continue;
      }

      checkedRequirements++;

      const key = [
        dateKey,
        rule.brandId,
        rule.processId,
      ].join("_");

      const assigned = assignmentCounts.get(key) || 0;

      if (assigned < rule.minimumStaff) {
        gaps.push({
          date: dateKey,
          brand: rule.brand.name,
          process: rule.process.name,
          required: rule.minimumStaff,
          assigned,
          missing: rule.minimumStaff - assigned,
        });
      }
    }
  }

  return {
    gaps,
    checkedRequirements,
    totalMissingStaff: gaps.reduce(
      (total, gap) => total + gap.missing,
      0
    ),
  };
}

// Reusable statistic card
function StatCard({
  title,
  value,
  href,
  color = "text-slate-900",
}: {
  title: string;
  value: number | string;
  href: string;
  color?: string;
}) {
  return (
    <Link
      href={href}
      className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm transition hover:-translate-y-1 hover:shadow-md"
    >
      <p className="text-sm text-slate-500">
        {title}
      </p>

      <p className={`mt-3 text-4xl font-bold ${color}`}>
        {value}
      </p>

      <p className="mt-3 text-sm text-blue-600">
        View details →
      </p>
    </Link>
  );
}

// Reusable information card
function InfoCard({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
      <h2 className="text-xl font-bold text-slate-900">
        {title}
      </h2>

      <p className="mt-2 text-slate-500">
        {description}
      </p>

      <div className="mt-5 rounded-lg bg-slate-50 p-4">
        {children}
      </div>
    </section>
  );
}

// Common dashboard layout
function DashboardLayout({
  subtitle,
  stats,
  children,
}: {
  subtitle: string;
  stats: {
    title: string;
    value: number | string;
    href: string;
    color: string;
  }[];
  children: ReactNode;
}) {
  return (
    <main className="min-h-screen bg-slate-100 p-6 md:p-10">
      <div className="mx-auto max-w-7xl">

        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-blue-600">
              SMART ROSTER MANAGEMENT
            </p>

            <h1 className="mt-2 text-3xl font-bold text-slate-900">
              Dashboard
            </h1>

            <p className="mt-2 text-slate-500">
              {subtitle}
            </p>
          </div>

          <Link
            href="/rosters"
            className="rounded-lg bg-blue-600 px-6 py-3 font-semibold text-white transition hover:bg-blue-700"
          >
            View Roster
          </Link>
        </div>

        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {stats.map((stat) => (
            <StatCard
              key={stat.title}
              title={stat.title}
              value={stat.value}
              href={stat.href}
              color={stat.color}
            />
          ))}
        </div>

        <div className="mt-8 grid gap-6 md:grid-cols-2">
          {children}
        </div>

      </div>
    </main>
  );
}

// Main dashboard content
async function DashboardContent() {

  // Wait for incoming request before accessing dynamic data
  await connection();

  const user = await getCurrentUserContext();

  // Check user authorization
  if (!user) {
    return (
      <main className="min-h-screen bg-slate-100 p-10">
        <div className="rounded-xl bg-white p-6 shadow-sm">

          <h1 className="text-xl font-bold text-red-600">
            Access Denied
          </h1>

          <p className="mt-2 text-slate-600">
            Your account is not linked to an active SmartRoster user.
            Please contact the administrator.
          </p>

        </div>
      </main>
    );
  }

  // ==========================================
  // ADMIN DASHBOARD
  // ==========================================

  if (user.role === "ADMIN") {

    const [
      totalEmployees,
      activeEmployees,
      totalPods,
      totalBrands,
      totalProcesses,
      pendingLeaves,
      draftRosters,
      publishedRosters,
      latestRoster,
    ] = await Promise.all([

      prisma.employee.count(),

      prisma.employee.count({
        where: {
          status: "ACTIVE",
        },
      }),

      prisma.pod.count(),

      prisma.brand.count(),

      prisma.process.count(),

      prisma.leaveRequest.count({
        where: {
          status: "PENDING",
        },
      }),

      prisma.roster.count({
        where: {
          status: "DRAFT",
        },
      }),

      prisma.roster.count({
        where: {
          status: "PUBLISHED",
        },
      }),

      prisma.roster.findFirst({
        orderBy: [
          { year: "desc" },
          { month: "desc" },
        ],
        include: {
          _count: {
            select: {
              assignments: true,
            },
          },
        },
      }),

    ]);

    // Calculate coverage of latest roster
    const coverage = latestRoster
      ? await getRosterCoverage(latestRoster)
      : null;

    // Admin dashboard statistics
    const stats = [
      {
        title: "Total Employees",
        value: totalEmployees,
        href: "/employees",
        color: "text-slate-900",
      },
      {
        title: "Active Employees",
        value: activeEmployees,
        href: "/employees",
        color: "text-green-600",
      },
      {
        title: "Total Pods",
        value: totalPods,
        href: "/pods",
        color: "text-blue-600",
      },
      {
        title: "Total Brands",
        value: totalBrands,
        href: "/brands",
        color: "text-purple-600",
      },
      {
        title: "Total Processes",
        value: totalProcesses,
        href: "/processes",
        color: "text-indigo-600",
      },
      {
        title: "Pending Leave Requests",
        value: pendingLeaves,
        href: "/leaves",
        color: "text-orange-600",
      },
      {
        title: "Draft Rosters",
        value: draftRosters,
        href: "/rosters",
        color: "text-yellow-600",
      },
      {
        title: "Published Rosters",
        value: publishedRosters,
        href: "/rosters",
        color: "text-green-600",
      },
    ];

    return (
      <DashboardLayout
        subtitle="Company-wide workforce overview"
        stats={stats}
      >

        <InfoCard
          title="Roster Overview"
          description="Latest monthly workforce schedule."
        >

          {latestRoster ? (
            <>

              <p className="font-semibold text-slate-800">
                {new Date(
                  latestRoster.year,
                  latestRoster.month - 1
                ).toLocaleDateString("en-IN", {
                  month: "long",
                  year: "numeric",
                })}
              </p>

              <p className="mt-2 text-sm text-slate-600">
                Status: {latestRoster.status}
              </p>

              <p className="mt-1 text-sm text-slate-600">
                Total assignments: {latestRoster._count.assignments}
              </p>

              <Link
                href="/rosters"
                className="mt-4 inline-block text-sm font-medium text-blue-600"
              >
                View roster →
              </Link>

            </>
          ) : (
            <p className="text-slate-600">
              No monthly roster has been created yet.
            </p>
          )}

        </InfoCard>

        <InfoCard
          title="Workforce Status"
          description="Current employee and leave management overview."
        >

          <p className="font-medium text-slate-800">
            {activeEmployees} active employees out of {totalEmployees}
          </p>

          <p className="mt-2 text-sm text-slate-600">
            {pendingLeaves} leave requests are waiting for review.
          </p>

          <Link
            href="/leaves"
            className="mt-4 inline-block text-sm font-medium text-blue-600"
          >
            Review leave requests →
          </Link>

        </InfoCard>

        <InfoCard
          title="Coverage Monitoring"
          description="Check whether the latest generated roster meets the required staffing levels."
        >

          {!latestRoster ? (

            <p className="text-slate-600">
              No roster is available. Create a monthly roster first.
            </p>

          ) : !coverage ? (

            <p className="text-slate-600">
              This roster has not been generated yet. Generate the roster
              to start coverage monitoring.
            </p>

          ) : (

            <div className="space-y-4">

              <div>
                <p className="text-sm text-slate-500">
                  Monitoring roster
                </p>

                <p className="font-semibold text-slate-800">
                  {new Date(
                    latestRoster.year,
                    latestRoster.month - 1
                  ).toLocaleDateString("en-IN", {
                    month: "long",
                    year: "numeric",
                  })}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">

                <div className="rounded-lg bg-white p-3">
                  <p className="text-sm text-slate-500">
                    Coverage gaps
                  </p>

                  <p className="mt-1 text-2xl font-bold text-red-600">
                    {coverage.gaps.length}
                  </p>
                </div>

                <div className="rounded-lg bg-white p-3">
                  <p className="text-sm text-slate-500">
                    Missing staff
                  </p>

                  <p className="mt-1 text-2xl font-bold text-orange-600">
                    {coverage.totalMissingStaff}
                  </p>
                </div>

              </div>

              <div className="rounded-lg bg-white p-3">
                <p className="text-sm text-slate-500">
                  Operating requirements checked
                </p>

                <p className="mt-1 text-xl font-semibold text-slate-800">
                  {coverage.checkedRequirements}
                </p>
              </div>

              {coverage.gaps.length > 0 ? (

                <div>
                  <h3 className="font-semibold text-red-600">
                    Coverage gaps detected
                  </h3>

                  <div className="mt-3 space-y-3">

                    {coverage.gaps.slice(0, 5).map((gap, index) => (
                      <div
                        key={`${gap.date}-${gap.brand}-${gap.process}-${index}`}
                        className="rounded-lg border border-red-100 bg-white p-3"
                      >

                        <p className="font-medium text-slate-800">
                          {gap.brand} — {gap.process}
                        </p>

                        <p className="mt-1 text-sm text-slate-500">
                          Date: {formatDate(new Date(`${gap.date}T00:00:00Z`))}
                        </p>

                        <p className="mt-1 text-sm text-slate-600">
                          Required: {gap.required} | Assigned: {gap.assigned}
                        </p>

                        <p className="mt-1 text-sm font-semibold text-red-600">
                          Missing: {gap.missing} employee(s)
                        </p>

                      </div>
                    ))}

                  </div>

                  {coverage.gaps.length > 5 && (
                    <p className="mt-3 text-sm text-slate-500">
                      And {coverage.gaps.length - 5} more coverage gaps.
                    </p>
                  )}

                </div>

              ) : (

                <div className="rounded-lg bg-green-50 p-4">
                  <p className="font-semibold text-green-700">
                    All checked coverage requirements are satisfied.
                  </p>

                  <p className="mt-1 text-sm text-green-600">
                    No staffing gaps were found in the latest roster.
                  </p>
                </div>

              )}

            </div>

          )}

          <Link
            href="/rosters"
            className="mt-4 inline-block text-sm font-medium text-blue-600"
          >
            Manage monthly rosters →
          </Link>

        </InfoCard>

      </DashboardLayout>
    );
  }

  // ==========================================
  // POD LEAD DASHBOARD
  // ==========================================

  if (user.role === "POD_LEAD") {

    const podId = user.pod!.id;

    const [
      totalEmployees,
      activeEmployees,
      pendingLeaves,
      latestRoster,
    ] = await Promise.all([

      prisma.employee.count({
        where: {
          podId,
        },
      }),

      prisma.employee.count({
        where: {
          podId,
          status: "ACTIVE",
        },
      }),

      prisma.leaveRequest.count({
        where: {
          status: "PENDING",
          employee: {
            podId,
          },
        },
      }),

      prisma.roster.findFirst({
        where: {
          assignments: {
            some: {
              employee: {
                podId,
              },
            },
          },
        },
        orderBy: [
          { year: "desc" },
          { month: "desc" },
        ],
        include: {
          assignments: {
            where: {
              employee: {
                podId,
              },
            },
            include: {
              employee: {
                select: {
                  fullName: true,
                },
              },
              brand: {
                select: {
                  name: true,
                },
              },
              process: {
                select: {
                  name: true,
                },
              },
            },
            orderBy: {
              date: "asc",
            },
            take: 10,
          },
          _count: {
            select: {
              assignments: {
                where: {
                  employee: {
                    podId,
                  },
                },
              },
            },
          },
        },
      }),

    ]);

    const stats = [
      {
        title: "Pod Employees",
        value: totalEmployees,
        href: "/employees",
        color: "text-slate-900",
      },
      {
        title: "Active Employees",
        value: activeEmployees,
        href: "/employees",
        color: "text-green-600",
      },
      {
        title: "Pending Leaves",
        value: pendingLeaves,
        href: "/leaves",
        color: "text-orange-600",
      },
    ];

    return (
      <DashboardLayout
        subtitle={`Pod Lead Dashboard — ${user.pod!.name}`}
        stats={stats}
      >

        <InfoCard
          title="Pod Roster Overview"
          description="Your pod's latest roster assignments."
        >

          {latestRoster ? (
            <>

              <p className="font-semibold text-slate-800">
                {new Date(
                  latestRoster.year,
                  latestRoster.month - 1
                ).toLocaleDateString("en-IN", {
                  month: "long",
                  year: "numeric",
                })}
              </p>

              <p className="mt-2 text-sm text-slate-600">
                Roster status: {latestRoster.status}
              </p>

              <p className="mt-1 text-sm text-slate-600">
                Your pod assignments: {latestRoster._count.assignments}
              </p>

              <Link
                href="/rosters"
                className="mt-4 inline-block text-sm font-medium text-blue-600"
              >
                View roster →
              </Link>

            </>
          ) : (
            <p className="text-slate-600">
              No roster assignments found for your pod.
            </p>
          )}

        </InfoCard>

        <InfoCard
          title="Recent Pod Assignments"
          description="Latest assignments belonging to your pod."
        >

          {latestRoster && latestRoster.assignments.length > 0 ? (

            <div className="space-y-3">

              {latestRoster.assignments.map((assignment) => (
                <div
                  key={assignment.id}
                  className="border-b border-slate-200 pb-3 last:border-0"
                >

                  <p className="font-medium text-slate-800">
                    {assignment.employee.fullName}
                  </p>

                  <p className="text-sm text-slate-600">
                    {assignment.brand.name} — {assignment.process.name}
                  </p>

                  <p className="text-xs text-slate-500">
                    {formatDate(assignment.date)}
                  </p>

                </div>
              ))}

            </div>

          ) : (
            <p className="text-slate-600">
              No assignments available.
            </p>
          )}

        </InfoCard>

      </DashboardLayout>
    );
  }

  // ==========================================
  // EMPLOYEE DASHBOARD
  // ==========================================

  const employeeId = user.employee!.id;

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const [
    upcomingAssignments,
    pendingLeaves,
    approvedLeaves,
    weeklyOffs,
  ] = await Promise.all([

    prisma.rosterAssignment.findMany({
      where: {
        employeeId,
        date: {
          gte: today,
        },
      },
      include: {
        brand: {
          select: {
            name: true,
          },
        },
        process: {
          select: {
            name: true,
          },
        },
        roster: {
          select: {
            status: true,
          },
        },
      },
      orderBy: {
        date: "asc",
      },
      take: 10,
    }),

    prisma.leaveRequest.count({
      where: {
        employeeId,
        status: "PENDING",
      },
    }),

    prisma.leaveRequest.count({
      where: {
        employeeId,
        status: "APPROVED",
        endDate: {
          gte: today,
        },
      },
    }),

    prisma.weeklyOff.findMany({
      where: {
        employeeId,
      },
      orderBy: {
        dayOfWeek: "asc",
      },
    }),

  ]);

  const stats = [
    {
      title: "Upcoming Assignments",
      value: upcomingAssignments.length,
      href: "/rosters",
      color: "text-blue-600",
    },
    {
      title: "Pending Leave Requests",
      value: pendingLeaves,
      href: "/leaves",
      color: "text-orange-600",
    },
    {
      title: "Approved Leaves (Current/Future)",
      value: approvedLeaves,
      href: "/leaves",
      color: "text-green-600",
    },
  ];

  return (
    <DashboardLayout
      subtitle={`Welcome, ${user.employee!.fullName}`}
      stats={stats}
    >

      <InfoCard
        title="My Upcoming Roster"
        description="Your next scheduled work assignments."
      >

        {upcomingAssignments.length > 0 ? (

          <div className="space-y-3">

            {upcomingAssignments.map((assignment) => (
              <div
                key={assignment.id}
                className="border-b border-slate-200 pb-3 last:border-0"
              >

                <p className="font-semibold text-slate-800">
                  {formatDate(assignment.date)}
                </p>

                <p className="mt-1 text-sm text-slate-600">
                  {assignment.brand.name} — {assignment.process.name}
                </p>

                <p className="mt-1 text-xs text-slate-500">
                  Roster: {assignment.roster.status}
                </p>

              </div>
            ))}

          </div>

        ) : (
          <p className="text-slate-600">
            No upcoming roster assignments found.
          </p>
        )}

        <Link
          href="/rosters"
          className="mt-4 inline-block text-sm font-medium text-blue-600"
        >
          View my roster →
        </Link>

      </InfoCard>

      <InfoCard
        title="My Weekly Offs"
        description="Your configured weekly days off."
      >

        {weeklyOffs.length > 0 ? (

          <div className="flex flex-wrap gap-2">

            {weeklyOffs.map((off) => (
              <span
                key={off.id}
                className="rounded-lg bg-blue-100 px-3 py-2 text-sm font-medium text-blue-700"
              >
                {off.dayOfWeek}
              </span>
            ))}

          </div>

        ) : (
          <p className="text-slate-600">
            No weekly offs have been configured yet.
          </p>
        )}

      </InfoCard>

    </DashboardLayout>
  );
}

// Dashboard entry point
export default function Dashboard() {
  return (
    <Suspense
      fallback={
        <div className="p-10 text-lg">
          Loading dashboard...
        </div>
      }
    >
      <DashboardContent />
    </Suspense>
  );
}
