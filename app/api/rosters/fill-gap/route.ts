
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
] as const;

export async function POST(request: Request) {
  try {
    // 1. Verify Admin permission
    const user = await getCurrentUserContext();

    if (!user || user.role !== "ADMIN") {
      return NextResponse.json(
        { message: "Admin access required" },
        { status: 403 }
      );
    }

    // 2. Read request body
    const body = await request.json();

    const {
      rosterId,
      date,
      brandId,
      processId,
      employeeId,
    } = body;

    // 3. Validate required fields
    if (
      !rosterId ||
      !date ||
      !brandId ||
      !processId ||
      !employeeId ||
      typeof date !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(date)
    ) {
      return NextResponse.json(
        { message: "All fields are required" },
        { status: 400 }
      );
    }

    // 4. Validate calendar date
    const assignmentDate = new Date(`${date}T00:00:00.000Z`);

    if (
      Number.isNaN(assignmentDate.getTime()) ||
      assignmentDate.toISOString().slice(0, 10) !== date
    ) {
      return NextResponse.json(
        { message: "Invalid assignment date" },
        { status: 400 }
      );
    }

    // 5. Database transaction
    const result = await prisma.$transaction(
      async (tx) => {

        // Find roster
        const roster = await tx.roster.findUnique({
          where: {
            id: rosterId,
          },
        });

        if (!roster) {
          throw new Error("ROSTER_NOT_FOUND");
        }

        // Only Draft roster can be edited
        if (roster.status !== "DRAFT") {
          throw new Error("ROSTER_NOT_DRAFT");
        }

        // Check date belongs to roster month
        if (
          assignmentDate.getUTCFullYear() !== roster.year ||
          assignmentDate.getUTCMonth() + 1 !== roster.month
        ) {
          throw new Error("INVALID_ROSTER_DATE");
        }

        // Get weekday
        const day = dayNames[assignmentDate.getUTCDay()];

        // 6. Check operating rule
        const rule = await tx.operatingRule.findUnique({
          where: {
            brandId_processId_dayOfWeek: {
              brandId,
              processId,
              dayOfWeek: day,
            },
          },
        });

        if (!rule || !rule.isOperating) {
          throw new Error("PROCESS_NOT_OPERATING");
        }

        // 7. Check holiday
        const holiday = await tx.holiday.findUnique({
          where: {
            date: assignmentDate,
          },
        });

        if (holiday && !rule.operatesOnHolidays) {
          throw new Error("HOLIDAY_CLOSED");
        }

        // 8. Find employee
        const employee = await tx.employee.findUnique({
          where: {
            id: employeeId,
          },
          include: {
            weeklyOffs: true,
            assignments: true,
          },
        });

        if (!employee || employee.status !== "ACTIVE") {
          throw new Error("EMPLOYEE_NOT_ACTIVE");
        }

        // 9. Check Brand and Process eligibility
        const eligible = employee.assignments.some(
          (assignment) =>
            assignment.brandId === brandId &&
            assignment.processId === processId
        );

        if (!eligible) {
          throw new Error("EMPLOYEE_NOT_ELIGIBLE");
        }

        // 10. Check weekly off
        const hasWeeklyOff = employee.weeklyOffs.some(
          (off) => off.dayOfWeek === day
        );

        if (hasWeeklyOff) {
          throw new Error("EMPLOYEE_WEEKLY_OFF");
        }

        // 11. Check approved leave
        const leave = await tx.leaveRequest.findFirst({
          where: {
            employeeId,
            status: "APPROVED",
            startDate: {
              lte: assignmentDate,
            },
            endDate: {
              gte: assignmentDate,
            },
          },
        });

        if (leave) {
          throw new Error("EMPLOYEE_ON_LEAVE");
        }

        // 12. Check employee availability
        const unavailable =
          await tx.employeeAvailability.findFirst({
            where: {
              employeeId,
              date: assignmentDate,
              status: "UNAVAILABLE",
            },
          });

        if (unavailable) {
          throw new Error("EMPLOYEE_UNAVAILABLE");
        }

        // 13. Prevent duplicate same-day assignment
        const duplicate = await tx.rosterAssignment.findFirst({
          where: {
            rosterId,
            employeeId,
            date: assignmentDate,
          },
        });

        if (duplicate) {
          throw new Error("EMPLOYEE_ALREADY_ASSIGNED");
        }

        // 14. Check current staffing count
        const currentCount = await tx.rosterAssignment.count({
          where: {
            rosterId,
            date: assignmentDate,
            brandId,
            processId,
          },
        });

        if (currentCount >= rule.minimumStaff) {
          throw new Error("GAP_ALREADY_FILLED");
        }

        // 15. Create manual assignment
        return await tx.rosterAssignment.create({
          data: {
            rosterId,
            employeeId,
            brandId,
            processId,
            date: assignmentDate,
            isManual: true,
            notes: "Coverage gap filled manually by admin",
          },
        });
      },
      {
        maxWait: 10000,
        timeout: 20000,
      }
    );

    // 16. Success response
    return NextResponse.json({
      success: true,
      message: "Coverage gap filled successfully",
      data: result,
    });

  } catch (error) {

    const code =
      error instanceof Error ? error.message : "";

    // Known validation errors
    const errors: Record<
      string,
      { message: string; status: number }
    > = {
      ROSTER_NOT_FOUND: {
        message: "Roster not found",
        status: 404,
      },
      ROSTER_NOT_DRAFT: {
        message: "Published roster cannot be edited",
        status: 409,
      },
      INVALID_ROSTER_DATE: {
        message: "Date does not belong to this roster month",
        status: 400,
      },
      PROCESS_NOT_OPERATING: {
        message: "This process is not operating on this date",
        status: 400,
      },
      HOLIDAY_CLOSED: {
        message: "This process is closed on the holiday",
        status: 400,
      },
      EMPLOYEE_NOT_ACTIVE: {
        message: "Employee is not active",
        status: 400,
      },
      EMPLOYEE_NOT_ELIGIBLE: {
        message: "Employee is not eligible for this process",
        status: 400,
      },
      EMPLOYEE_WEEKLY_OFF: {
        message: "Employee has weekly off on this date",
        status: 400,
      },
      EMPLOYEE_ON_LEAVE: {
        message: "Employee has approved leave",
        status: 400,
      },
      EMPLOYEE_UNAVAILABLE: {
        message: "Employee is unavailable on this date",
        status: 400,
      },
      EMPLOYEE_ALREADY_ASSIGNED: {
        message: "Employee already has an assignment on this date",
        status: 409,
      },
      GAP_ALREADY_FILLED: {
        message: "This coverage gap has already been filled",
        status: 409,
      },
    };

    // Return validation error
    if (errors[code]) {
      return NextResponse.json(
        {
          message: errors[code].message,
        },
        {
          status: errors[code].status,
        }
      );
    }

    // Handle Prisma duplicate record error
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "P2002"
    ) {
      return NextResponse.json(
        {
          message:
            "This employee already has an assignment for this date.",
        },
        { status: 409 }
      );
    }

    // Log unexpected errors
    console.error("Fill coverage gap error:", error);

    const detailedError =
      error instanceof Error
        ? error.message
        : String(error);

    return NextResponse.json(
      {
        message:
          process.env.NODE_ENV === "development"
            ? detailedError
            : "Failed to fill coverage gap",
      },
      { status: 500 }
    );
  }
}
