
import { NextResponse } from "next/server";
import { auth, currentUser } from "@clerk/nextjs/server";
import { prisma } from "@/lib/prisma";

// Only Admin users can generate or regenerate rosters.
async function isAdmin() {
  const { userId } = await auth();

  if (!userId) return false;

  const user = await currentUser();

  return user?.publicMetadata?.role === "admin";
}

const dayNames = [
  "SUNDAY",
  "MONDAY",
  "TUESDAY",
  "WEDNESDAY",
  "THURSDAY",
  "FRIDAY",
  "SATURDAY",
] as const;

type CoverageGap = {
  date: string;
  brand: string;
  process: string;
  required: number;
  assigned: number;
  missing: number;
  reason: string;
};

type ConfigurationIssue = {
  date: string;
  brand: string;
  process: string;
  reason: string;
};

function getDateKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export async function POST(request: Request) {
  try {
    // Authentication and Admin authorization
    const admin = await isAdmin();

    if (!admin) {
      return NextResponse.json(
        { message: "Forbidden. Admin access required." },
        { status: 403 }
      );
    }

    const body = await request.json();
    const rosterId = body.rosterId;

    if (
      typeof rosterId !== "string" ||
      rosterId.trim().length === 0
    ) {
      return NextResponse.json(
        { message: "Roster ID is required" },
        { status: 400 }
      );
    }

    const result = await prisma.$transaction(async (tx) => {
      // 1. Find roster
      const roster = await tx.roster.findUnique({
        where: { id: rosterId },
      });

      if (!roster) {
        throw new Error("ROSTER_NOT_FOUND");
      }

      if (roster.status !== "DRAFT") {
        throw new Error("ONLY_DRAFT_ROSTERS_CAN_BE_GENERATED");
      }

      // 2. Selected month date range
      const monthStart = new Date(
        Date.UTC(roster.year, roster.month - 1, 1)
      );

      const monthEnd = new Date(
        Date.UTC(roster.year, roster.month, 0)
      );

      // 3. Fetch all employees.
      // Active employees are candidates.
      // All employees are needed to validate manual assignments.
      const employees = await tx.employee.findMany({
        include: {
          assignments: {
            select: {
              brandId: true,
              processId: true,
            },
          },
          weeklyOffs: true,
        },
        orderBy: { fullName: "asc" },
      });

      const employeeMap = new Map(
        employees.map((employee) => [employee.id, employee])
      );

      const activeEmployees = employees.filter(
        (employee) => employee.status === "ACTIVE"
      );

      // 4. Fetch all brands and processes for readable reports
      const brands = await tx.brand.findMany();
      const processes = await tx.process.findMany();

      const brandMap = new Map(
        brands.map((brand) => [brand.id, brand.name])
      );

      const processMap = new Map(
        processes.map((process) => [process.id, process.name])
      );

      // 5. Fetch operating rules
      const operatingRules = await tx.operatingRule.findMany();

      const ruleMap = new Map(
        operatingRules.map((rule) => [
          `${rule.brandId}_${rule.processId}_${rule.dayOfWeek}`,
          rule,
        ])
      );

      // 6. Fetch holidays
      const holidays = await tx.holiday.findMany({
        where: {
          date: {
            gte: monthStart,
            lte: monthEnd,
          },
        },
      });

      const holidayDates = new Set(
        holidays.map((holiday) => getDateKey(holiday.date))
      );

      // 7. Fetch approved leaves overlapping this month
      const approvedLeaves = await tx.leaveRequest.findMany({
        where: {
          status: "APPROVED",
          startDate: { lte: monthEnd },
          endDate: { gte: monthStart },
        },
      });

      // 8. Fetch date-specific availability
      const availabilityRecords =
        await tx.employeeAvailability.findMany({
          where: {
            date: {
              gte: monthStart,
              lte: monthEnd,
            },
          },
        });

      const availabilityMap = new Map(
        availabilityRecords.map((record) => [
          `${record.employeeId}_${getDateKey(record.date)}`,
          record.status,
        ])
      );

      // 9. Prepare employee eligibility and weekly offs
      const eligibleEmployees = activeEmployees.map((employee) => ({
        ...employee,
        eligiblePairs: new Set(
          employee.assignments.map(
            (assignment) =>
              `${assignment.brandId}_${assignment.processId}`
          )
        ),
        weeklyOffDays: new Set(
          employee.weeklyOffs.map((off) => off.dayOfWeek)
        ),
      }));

      // 10. Discover combinations from BOTH assignments and rules.
      // This ensures a configured process with zero eligible employees
      // is still checked for coverage.
      const combinations = new Map<
        string,
        { brandId: string; processId: string }
      >();

      for (const employee of employees) {
        for (const assignment of employee.assignments) {
          const key = `${assignment.brandId}_${assignment.processId}`;

          combinations.set(key, {
            brandId: assignment.brandId,
            processId: assignment.processId,
          });
        }
      }

      for (const rule of operatingRules) {
        const key = `${rule.brandId}_${rule.processId}`;

        combinations.set(key, {
          brandId: rule.brandId,
          processId: rule.processId,
        });
      }

      // 11. Fetch existing manual assignments
      const manualAssignments =
        await tx.rosterAssignment.findMany({
          where: {
            rosterId,
            isManual: true,
          },
        });

      // 12. Validate manual assignments BEFORE deleting old
      // automatic assignments or creating new ones.
      const manualConflicts: string[] = [];

      for (const assignment of manualAssignments) {
        const dateKey = getDateKey(assignment.date);
        const employee = employeeMap.get(assignment.employeeId);

        if (
          assignment.date < monthStart ||
          assignment.date > monthEnd
        ) {
          manualConflicts.push(
            `${dateKey}: Manual assignment is outside the roster month.`
          );
          continue;
        }

        if (!employee || employee.status !== "ACTIVE") {
          manualConflicts.push(
            `${dateKey}: Assigned employee is missing or inactive.`
          );
          continue;
        }

        const pairKey = `${assignment.brandId}_${assignment.processId}`;

        const isEligible = employee.assignments.some(
          (item) =>
            `${item.brandId}_${item.processId}` === pairKey
        );

        if (!isEligible) {
          manualConflicts.push(
            `${dateKey}: ${employee.fullName} is not eligible for this brand and process.`
          );
          continue;
        }

        const dayOfWeek = dayNames[assignment.date.getUTCDay()];

        const hasWeeklyOff = employee.weeklyOffs.some(
          (off) => off.dayOfWeek === dayOfWeek
        );

        if (hasWeeklyOff) {
          manualConflicts.push(
            `${dateKey}: ${employee.fullName} has a weekly off.`
          );
          continue;
        }

        const onApprovedLeave = approvedLeaves.some(
          (leave) =>
            leave.employeeId === employee.id &&
            getDateKey(leave.startDate) <= dateKey &&
            getDateKey(leave.endDate) >= dateKey
        );

        if (onApprovedLeave) {
          manualConflicts.push(
            `${dateKey}: ${employee.fullName} has approved leave.`
          );
          continue;
        }

        const availability = availabilityMap.get(
          `${employee.id}_${dateKey}`
        );

        if (availability === "UNAVAILABLE") {
          manualConflicts.push(
            `${dateKey}: ${employee.fullName} is marked unavailable.`
          );
          continue;
        }

        const rule = ruleMap.get(
          `${assignment.brandId}_${assignment.processId}_${dayOfWeek}`
        );

        if (!rule) {
          manualConflicts.push(
            `${dateKey}: Operating rule is missing for the manual assignment.`
          );
          continue;
        }

        if (!rule.isOperating) {
          manualConflicts.push(
            `${dateKey}: This process is not operating on this day.`
          );
          continue;
        }

        if (
          holidayDates.has(dateKey) &&
          !rule.operatesOnHolidays
        ) {
          manualConflicts.push(
            `${dateKey}: This process is closed on the company holiday.`
          );
        }
      }

      // If manual assignments contain conflicts, stop safely.
      // Existing automatic assignments remain untouched.
      if (manualConflicts.length > 0) {
        return {
          blocked: true as const,
          manualConflicts,
        };
      }

      // 13. Track valid manual assignments
      const assignedByDate = new Map<string, Set<string>>();
      const monthlyCount = new Map<string, number>();

      for (const assignment of manualAssignments) {
        const dateKey = getDateKey(assignment.date);

        if (!assignedByDate.has(dateKey)) {
          assignedByDate.set(dateKey, new Set());
        }

        assignedByDate.get(dateKey)!.add(assignment.employeeId);

        monthlyCount.set(
          assignment.employeeId,
          (monthlyCount.get(assignment.employeeId) || 0) + 1
        );
      }

      // 14. Prepare generated assignments and reports
      const generatedAssignments: {
        rosterId: string;
        employeeId: string;
        brandId: string;
        processId: string;
        date: Date;
        isManual: boolean;
      }[] = [];

      const coverageGaps: CoverageGap[] = [];
      const configurationIssues: ConfigurationIssue[] = [];

      // 15. Process every date in the month
      for (
        let current = new Date(monthStart);
        current <= monthEnd;
        current.setUTCDate(current.getUTCDate() + 1)
      ) {
        const date = new Date(current);
        const dateKey = getDateKey(date);
        const dayOfWeek = dayNames[date.getUTCDay()];
        const isHoliday = holidayDates.has(dateKey);

        if (!assignedByDate.has(dateKey)) {
          assignedByDate.set(dateKey, new Set());
        }

        const assignedToday = assignedByDate.get(dateKey)!;

        // 16. Process every discovered brand-process combination
        for (const combination of combinations.values()) {
          const { brandId, processId } = combination;

          const pairKey = `${brandId}_${processId}`;
          const ruleKey = `${brandId}_${processId}_${dayOfWeek}`;
          const rule = ruleMap.get(ruleKey);

          const brandName = brandMap.get(brandId) || brandId;
          const processName = processMap.get(processId) || processId;

          // Missing rules are configuration issues, not staffing gaps.
          if (!rule) {
            configurationIssues.push({
              date: dateKey,
              brand: brandName,
              process: processName,
              reason: "Operating rule is missing",
            });

            continue;
          }

          // Skip non-operating days
          if (!rule.isOperating) {
            continue;
          }

          // Skip holidays when operation is not allowed
          if (isHoliday && !rule.operatesOnHolidays) {
            continue;
          }

          const requiredStaff = rule.minimumStaff;

          if (requiredStaff === 0) {
            continue;
          }

          // Count already validated manual assignments
          const manuallyAssigned = manualAssignments.filter(
            (assignment) =>
              getDateKey(assignment.date) === dateKey &&
              assignment.brandId === brandId &&
              assignment.processId === processId
          );

          let assignedCount = manuallyAssigned.length;

          if (assignedCount >= requiredStaff) {
            continue;
          }

          // 17. Find eligible employees
          const candidates = eligibleEmployees.filter((employee) => {
            if (!employee.eligiblePairs.has(pairKey)) {
              return false;
            }

            // One employee can receive only one assignment per day
            if (assignedToday.has(employee.id)) {
              return false;
            }

            // Weekly off restriction
            if (employee.weeklyOffDays.has(dayOfWeek)) {
              return false;
            }

            // Approved leave restriction
            const onApprovedLeave = approvedLeaves.some(
              (leave) =>
                leave.employeeId === employee.id &&
                getDateKey(leave.startDate) <= dateKey &&
                getDateKey(leave.endDate) >= dateKey
            );

            if (onApprovedLeave) {
              return false;
            }

            // Date-specific unavailability restriction
            const availability = availabilityMap.get(
              `${employee.id}_${dateKey}`
            );

            if (availability === "UNAVAILABLE") {
              return false;
            }

            return true;
          });

          // 18. Fair allocation
          candidates.sort((a, b) => {
            const countA = monthlyCount.get(a.id) || 0;
            const countB = monthlyCount.get(b.id) || 0;

            if (countA !== countB) {
              return countA - countB;
            }

            return a.fullName.localeCompare(b.fullName);
          });

          // 19. Assign employees until minimum coverage is reached
          for (const employee of candidates) {
            if (assignedCount >= requiredStaff) {
              break;
            }

            generatedAssignments.push({
              rosterId,
              employeeId: employee.id,
              brandId,
              processId,
              date: new Date(date),
              isManual: false,
            });

            assignedToday.add(employee.id);

            monthlyCount.set(
              employee.id,
              (monthlyCount.get(employee.id) || 0) + 1
            );

            assignedCount++;
          }

          // 20. Report staffing gaps
          if (assignedCount < requiredStaff) {
            coverageGaps.push({
              date: dateKey,
              brand: brandName,
              process: processName,
              required: requiredStaff,
              assigned: assignedCount,
              missing: requiredStaff - assignedCount,
              reason: "Not enough eligible employees",
            });
          }
        }
      }

      // 21. Only now remove old automatic assignments.
      // This happens inside the transaction.
      await tx.rosterAssignment.deleteMany({
        where: {
          rosterId,
          isManual: false,
        },
      });

      // 22. Save newly generated assignments
      if (generatedAssignments.length > 0) {
        await tx.rosterAssignment.createMany({
          data: generatedAssignments,
        });
      }

      // 23. Update generation timestamp
      await tx.roster.update({
        where: { id: rosterId },
        data: {
          generatedAt: new Date(),
        },
      });

      return {
        blocked: false as const,
        rosterId,
        month: roster.month,
        year: roster.year,
        generatedAssignments: generatedAssignments.length,
        preservedManualAssignments: manualAssignments.length,
        coverageGaps,
        configurationIssues,
      };
    });

    // 24. Return manual assignment validation errors
    if (result.blocked) {
      return NextResponse.json(
        {
          success: false,
          message:
            "Roster generation blocked because manual assignments contain conflicts.",
          manualConflicts: result.manualConflicts,
        },
        { status: 409 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Roster generation completed",
      data: result,
    });
  } catch (error) {
    console.error("Roster generation error:", error);

    if (error instanceof Error) {
      if (error.message === "ROSTER_NOT_FOUND") {
        return NextResponse.json(
          { message: "Roster not found" },
          { status: 404 }
        );
      }

      if (
        error.message === "ONLY_DRAFT_ROSTERS_CAN_BE_GENERATED"
      ) {
        return NextResponse.json(
          { message: "Only draft rosters can be generated" },
          { status: 409 }
        );
      }
    }

    return NextResponse.json(
      { message: "Failed to generate roster" },
      { status: 500 }
    );
  }
}
