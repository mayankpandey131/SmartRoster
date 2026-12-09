
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUserContext } from "@/lib/authorization";

const dayNames = [
  "SUNDAY",
  "MONDAY",
  "TUESDAY",
  "WEDNESDAY",
  "THURSDAY",
  "FRIDAY",
  "SATURDAY",
];

function dateKey(date: Date) {
  return date.toISOString().slice(0, 10);
}

export async function GET(request: Request) {
  try {
    const user = await getCurrentUserContext();

    if (!user) {
      return NextResponse.json(
        { message: "Valid account required" },
        { status: 403 }
      );
    }

    const rosterId = new URL(request.url).searchParams.get("rosterId");

    if (!rosterId) {
      return NextResponse.json(
        { message: "Roster ID is required" },
        { status: 400 }
      );
    }

    const roster = await prisma.roster.findUnique({
      where: { id: rosterId },
      include: {
        assignments: true,
      },
    });

    if (!roster) {
      return NextResponse.json(
        { message: "Roster not found" },
        { status: 404 }
      );
    }

    const monthStart = new Date(
      Date.UTC(roster.year, roster.month - 1, 1)
    );

    const monthEnd = new Date(
      Date.UTC(roster.year, roster.month, 0)
    );

    const [
      rules,
      employees,
      holidays,
      leaves,
      availability,
    ] = await Promise.all([
      prisma.operatingRule.findMany({
        include: {
          brand: { select: { name: true } },
          process: { select: { name: true } },
        },
      }),
      prisma.employee.findMany({
        where: { status: "ACTIVE" },
        include: {
          assignments: true,
          weeklyOffs: true,
        },
      }),
      prisma.holiday.findMany({
        where: {
          date: { gte: monthStart, lte: monthEnd },
        },
      }),
      prisma.leaveRequest.findMany({
        where: {
          status: "APPROVED",
          startDate: { lte: monthEnd },
          endDate: { gte: monthStart },
        },
      }),
      prisma.employeeAvailability.findMany({
        where: {
          date: { gte: monthStart, lte: monthEnd },
        },
      }),
    ]);

    const holidaySet = new Set(holidays.map(h => dateKey(h.date)));

    const gaps = [];

    for (
      let current = new Date(monthStart);
      current <= monthEnd;
      current.setUTCDate(current.getUTCDate() + 1)
    ) {
      const date = new Date(current);
      const key = dateKey(date);
      const day = dayNames[date.getUTCDay()];
      const holiday = holidaySet.has(key);

      for (const rule of rules) {
        if (rule.dayOfWeek !== day || !rule.isOperating) continue;
        if (holiday && !rule.operatesOnHolidays) continue;

        const assigned = roster.assignments.filter(
          a =>
            dateKey(a.date) === key &&
            a.brandId === rule.brandId &&
            a.processId === rule.processId
        );

        const assignedEmployeeIds = new Set(
          roster.assignments
            .filter(a => dateKey(a.date) === key)
            .map(a => a.employeeId)
        );

        const eligibleAvailable = employees.filter(employee => {
          const eligible = employee.assignments.some(
            a =>
              a.brandId === rule.brandId &&
              a.processId === rule.processId
          );

          if (!eligible || assignedEmployeeIds.has(employee.id)) {
            return false;
          }

          if (
            employee.weeklyOffs.some(
              off => off.dayOfWeek === day
            )
          ) {
            return false;
          }

          if (
            leaves.some(
              leave =>
                leave.employeeId === employee.id &&
                dateKey(leave.startDate) <= key &&
                dateKey(leave.endDate) >= key
            )
          ) {
            return false;
          }

          if (
            availability.some(
              record =>
                record.employeeId === employee.id &&
                dateKey(record.date) === key &&
                record.status === "UNAVAILABLE"
            )
          ) {
            return false;
          }

          return true;
        });

        const missing = Math.max(
          0,
          rule.minimumStaff - assigned.length
        );

        if (missing > 0) {
          gaps.push({
            date: key,
            brandId: rule.brandId,
            processId: rule.processId,
            brand: rule.brand.name,
            process: rule.process.name,
            required: rule.minimumStaff,
            assigned: assigned.length,
            missing,
            reason:
              eligibleAvailable.length === 0
                ? "No eligible employees available"
                : "Not enough eligible employees",
            eligibleEmployees: eligibleAvailable.map(e => ({
              id: e.id,
              fullName: e.fullName,
              employeeCode: e.employeeCode,
            })),
          });
        }
      }
    }

    return NextResponse.json({
      success: true,
      data: gaps,
    });
  } catch (error) {
    console.error("Coverage report error:", error);

    return NextResponse.json(
      { message: "Failed to calculate coverage gaps" },
      { status: 500 }
    );
  }
}
