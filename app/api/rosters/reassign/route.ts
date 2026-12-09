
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

// GET: Fetch eligible replacement employees (Admin only)
export async function GET(request: Request) {
  try {
    const context = await getCurrentUserContext();

    if (!context || context.role !== "ADMIN") {
      return NextResponse.json(
        { success: false, message: "Admin access required." },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(request.url);
    const assignmentId = searchParams.get("assignmentId");

    if (!assignmentId) {
      return NextResponse.json(
        { success: false, message: "Assignment ID is required." },
        { status: 400 }
      );
    }

    const existing = await prisma.rosterAssignment.findUnique({
      where: { id: assignmentId },
      include: {
        roster: true,
        employee: {
          select: {
            id: true,
            fullName: true,
            employeeCode: true,
          },
        },
        brand: {
          select: { id: true, name: true },
        },
        process: {
          select: { id: true, name: true },
        },
      },
    });

    if (!existing) {
      return NextResponse.json(
        { success: false, message: "Roster assignment not found." },
        { status: 404 }
      );
    }

    if (existing.roster.status !== "PUBLISHED") {
      return NextResponse.json(
        {
          success: false,
          message: "This API is for published roster reassignment.",
        },
        { status: 409 }
      );
    }

    const dayOfWeek = dayNames[existing.date.getUTCDay()];

    // Find active employees eligible for the same brand and process.
    const employees = await prisma.employee.findMany({
      where: {
        status: "ACTIVE",
        id: { not: existing.employeeId },
        assignments: {
          some: {
            brandId: existing.brandId,
            processId: existing.processId,
          },
        },
      },
      include: {
        weeklyOffs: true,
      },
      orderBy: {
        fullName: "asc",
      },
    });

    // Remove employees who are unavailable on this date.
    const availableEmployees = [];

    for (const employee of employees) {
      const hasWeeklyOff = employee.weeklyOffs.some(
        (off) => off.dayOfWeek === dayOfWeek
      );

      if (hasWeeklyOff) continue;

      const approvedLeave = await prisma.leaveRequest.findFirst({
        where: {
          employeeId: employee.id,
          status: "APPROVED",
          startDate: { lte: existing.date },
          endDate: { gte: existing.date },
        },
        select: { id: true },
      });

      if (approvedLeave) continue;

      const unavailable = await prisma.employeeAvailability.findFirst({
        where: {
          employeeId: employee.id,
          date: existing.date,
          status: "UNAVAILABLE",
        },
        select: { id: true },
      });

      if (unavailable) continue;

      const alreadyAssigned = await prisma.rosterAssignment.findFirst({
        where: {
          rosterId: existing.rosterId,
          employeeId: employee.id,
          date: existing.date,
        },
        select: { id: true },
      });

      if (alreadyAssigned) continue;

      availableEmployees.push({
        id: employee.id,
        fullName: employee.fullName,
        employeeCode: employee.employeeCode,
        email: employee.email,
      });
    }

    return NextResponse.json({
      success: true,
      data: {
        assignment: {
          id: existing.id,
          date: existing.date,
          rosterId: existing.rosterId,
          rosterStatus: existing.roster.status,
          currentEmployee: existing.employee,
          brand: existing.brand,
          process: existing.process,
        },
        availableEmployees,
        count: availableEmployees.length,
      },
    });
  } catch (error) {
    console.error("Fetch replacement employees error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to fetch replacement employees.",
      },
      { status: 500 }
    );
  }
}

// POST: Reassign a published roster assignment (Admin only)
export async function POST(request: Request) {
  try {
    const context = await getCurrentUserContext();

    if (!context || context.role !== "ADMIN") {
      return NextResponse.json(
        { success: false, message: "Admin access required." },
        { status: 403 }
      );
    }

    const body = await request.json();

    const { assignmentId, employeeId, reason } = body;

    if (
      typeof assignmentId !== "string" ||
      !assignmentId.trim() ||
      typeof employeeId !== "string" ||
      !employeeId.trim()
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Assignment ID and replacement employee ID are required.",
        },
        { status: 400 }
      );
    }

    if (reason !== undefined && typeof reason !== "string") {
      return NextResponse.json(
        { success: false, message: "Invalid reassignment reason." },
        { status: 400 }
      );
    }

    const result = await prisma.$transaction(async (tx) => {
      // 1. Find the existing assignment.
      const existing = await tx.rosterAssignment.findUnique({
        where: { id: assignmentId },
        include: {
          roster: true,
        },
      });

      if (!existing) {
        throw new Error("ASSIGNMENT_NOT_FOUND");
      }

      // 2. This endpoint handles published rosters only.
      if (existing.roster.status !== "PUBLISHED") {
        throw new Error("ROSTER_NOT_PUBLISHED");
      }

      // 3. Prevent selecting the same employee.
      if (existing.employeeId === employeeId) {
        throw new Error("SAME_EMPLOYEE");
      }

      // 4. Find the replacement employee.
      const employee = await tx.employee.findUnique({
        where: { id: employeeId },
        include: { weeklyOffs: true },
      });

      if (!employee || employee.status !== "ACTIVE") {
        throw new Error("EMPLOYEE_NOT_ACTIVE");
      }

      // 5. Check brand and process eligibility.
      const eligibility = await tx.assignment.findFirst({
        where: {
          employeeId,
          brandId: existing.brandId,
          processId: existing.processId,
        },
      });

      if (!eligibility) {
        throw new Error("EMPLOYEE_NOT_ELIGIBLE");
      }

      // 6. Check weekly off.
      const dayOfWeek = dayNames[existing.date.getUTCDay()];

      if (
        employee.weeklyOffs.some(
          (off) => off.dayOfWeek === dayOfWeek
        )
      ) {
        throw new Error("EMPLOYEE_WEEKLY_OFF");
      }

      // 7. Check approved leave.
      const approvedLeave = await tx.leaveRequest.findFirst({
        where: {
          employeeId,
          status: "APPROVED",
          startDate: { lte: existing.date },
          endDate: { gte: existing.date },
        },
      });

      if (approvedLeave) {
        throw new Error("EMPLOYEE_ON_LEAVE");
      }

      // 8. Check date-specific unavailability.
      const unavailable = await tx.employeeAvailability.findFirst({
        where: {
          employeeId,
          date: existing.date,
          status: "UNAVAILABLE",
        },
      });

      if (unavailable) {
        throw new Error("EMPLOYEE_UNAVAILABLE");
      }

      // 9. Check another assignment on the same date.
      const alreadyAssigned = await tx.rosterAssignment.findFirst({
        where: {
          rosterId: existing.rosterId,
          employeeId,
          date: existing.date,
          NOT: { id: assignmentId },
        },
      });

      if (alreadyAssigned) {
        throw new Error("EMPLOYEE_ALREADY_ASSIGNED");
      }

      // 10. Save reassignment history before changing the assignment.
      await tx.rosterAssignmentHistory.create({
        data: {
          rosterAssignmentId: existing.id,
          fromEmployeeId: existing.employeeId,
          toEmployeeId: employeeId,
          changedByClerkUserId: context.userId,
          reason:
            typeof reason === "string" && reason.trim()
              ? reason.trim()
              : "Reassigned due to approved leave conflict.",
        },
      });

      // 11. Update the existing assignment.
      const updated = await tx.rosterAssignment.update({
        where: { id: assignmentId },
        data: {
          employeeId,
          isManual: true,
          notes:
            typeof reason === "string" && reason.trim()
              ? reason.trim()
              : "Manually reassigned due to approved leave conflict.",
        },
        include: {
          employee: {
            select: {
              id: true,
              fullName: true,
              employeeCode: true,
              email: true,
            },
          },
          brand: {
            select: {
              id: true,
              name: true,
            },
          },
          process: {
            select: {
              id: true,
              name: true,
            },
          },
          roster: {
            select: {
              id: true,
              month: true,
              year: true,
              status: true,
            },
          },
        },
      });

      return updated;
    });

    return NextResponse.json({
      success: true,
      message: "Published roster assignment reassigned successfully.",
      data: result,
    });
  } catch (error) {
    const errorCode =
      error instanceof Error ? error.message : "";

    const errorMessages: Record<
      string,
      { message: string; status: number }
    > = {
      ASSIGNMENT_NOT_FOUND: {
        message: "Roster assignment not found.",
        status: 404,
      },
      ROSTER_NOT_PUBLISHED: {
        message: "Only published rosters can be reassigned using this API.",
        status: 409,
      },
      SAME_EMPLOYEE: {
        message: "Please select a different employee.",
        status: 400,
      },
      EMPLOYEE_NOT_ACTIVE: {
        message: "Selected employee is not active.",
        status: 400,
      },
      EMPLOYEE_NOT_ELIGIBLE: {
        message: "Employee is not eligible for this brand and process.",
        status: 400,
      },
      EMPLOYEE_WEEKLY_OFF: {
        message: "Selected employee has a weekly off on this date.",
        status: 400,
      },
      EMPLOYEE_ON_LEAVE: {
        message: "Selected employee has approved leave on this date.",
        status: 400,
      },
      EMPLOYEE_UNAVAILABLE: {
        message: "Selected employee is marked unavailable on this date.",
        status: 400,
      },
      EMPLOYEE_ALREADY_ASSIGNED: {
        message: "Selected employee already has another assignment on this date.",
        status: 409,
      },
    };

    if (errorMessages[errorCode]) {
      const { message, status } = errorMessages[errorCode];

      return NextResponse.json(
        { success: false, message },
        { status }
      );
    }

    console.error("Published roster reassignment error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to reassign roster assignment.",
      },
      { status: 500 }
    );
  }
}
