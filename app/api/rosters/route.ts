
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUserContext } from "@/lib/authorization";

// Check whether the logged-in user is an Admin
async function isAdmin() {
  const user = await getCurrentUserContext();
  return user?.role === "ADMIN";
}

// GET: Fetch rosters according to the logged-in user's role
export async function GET(request: Request) {
  try {
    const user = await getCurrentUserContext();

    if (!user) {
      return NextResponse.json(
        { message: "Forbidden. Valid account required." },
        { status: 403 }
      );
    }

    // Define the assignments visible to the current user
    let assignmentScope:
      | {
          employee: {
            podId: string;
          };
        }
      | {
          employeeId: string;
        }
      | undefined;

    if (user.role === "POD_LEAD") {
      assignmentScope = {
        employee: {
          podId: user.pod!.id,
        },
      };
    } else if (user.role === "EMPLOYEE") {
      assignmentScope = {
        employeeId: user.employee!.id,
      };
    }

    const { searchParams } = new URL(request.url);
    const rosterId = searchParams.get("rosterId");

    // If rosterId is provided, fetch one detailed roster
    if (rosterId) {
      const roster = await prisma.roster.findFirst({
        where: {
          id: rosterId,
          ...(assignmentScope
            ? {
                assignments: {
                  some: assignmentScope,
                },
              }
            : {}),
        },
        include: {
          assignments: {
            where: assignmentScope,
            include: {
              employee: {
                select: {
                  id: true,
                  employeeCode: true,
                  fullName: true,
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
            },
            orderBy: [
              { date: "asc" },
              { employee: { fullName: "asc" } },
            ],
          },
          _count: {
            select: {
              assignments: {
                where: assignmentScope,
              },
            },
          },
        },
      });

      if (!roster) {
        return NextResponse.json(
          { message: "Roster not found or access denied" },
          { status: 404 }
        );
      }

      return NextResponse.json({
        success: true,
        data: roster,
      });
    }

    // Otherwise fetch all monthly rosters visible to this user
    const rosters = await prisma.roster.findMany({
      where: assignmentScope
        ? {
            assignments: {
              some: assignmentScope,
            },
          }
        : {},
      include: {
        _count: {
          select: {
            assignments: {
              where: assignmentScope,
            },
          },
        },
      },
      orderBy: [
        { year: "desc" },
        { month: "desc" },
      ],
    });

    return NextResponse.json(rosters);
  } catch (error) {
    console.error("Fetch rosters error:", error);

    return NextResponse.json(
      { message: "Failed to fetch rosters" },
      { status: 500 }
    );
  }
}

// POST: Create a new monthly roster (Admin only)
export async function POST(request: Request) {
  try {
    const admin = await isAdmin();

    if (!admin) {
      return NextResponse.json(
        { message: "Forbidden. Admin access required." },
        { status: 403 }
      );
    }

    const body = await request.json();

    const {
      month,
      year,
      shiftStart = "09:00",
      shiftEnd = "18:00",
      breakMinutes = 60,
    } = body;

    if (
      !Number.isInteger(month) ||
      month < 1 ||
      month > 12
    ) {
      return NextResponse.json(
        { message: "Month must be between 1 and 12" },
        { status: 400 }
      );
    }

    if (
      !Number.isInteger(year) ||
      year < 2020 ||
      year > 2100
    ) {
      return NextResponse.json(
        { message: "Please provide a valid year" },
        { status: 400 }
      );
    }

    const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;

    if (
      typeof shiftStart !== "string" ||
      typeof shiftEnd !== "string" ||
      !timePattern.test(shiftStart) ||
      !timePattern.test(shiftEnd)
    ) {
      return NextResponse.json(
        { message: "Shift time must be in HH:mm format" },
        { status: 400 }
      );
    }

    const [startHour, startMinute] = shiftStart
      .split(":")
      .map(Number);

    const [endHour, endMinute] = shiftEnd
      .split(":")
      .map(Number);

    const startTime = startHour * 60 + startMinute;
    const endTime = endHour * 60 + endMinute;

    if (endTime <= startTime) {
      return NextResponse.json(
        { message: "Shift end time must be after start time" },
        { status: 400 }
      );
    }

    if (
      !Number.isInteger(breakMinutes) ||
      breakMinutes < 0 ||
      breakMinutes >= endTime - startTime
    ) {
      return NextResponse.json(
        { message: "Please provide a valid break duration" },
        { status: 400 }
      );
    }

    const existingRoster = await prisma.roster.findUnique({
      where: {
        month_year: {
          month,
          year,
        },
      },
    });

    if (existingRoster) {
      return NextResponse.json(
        { message: "Roster already exists for this month" },
        { status: 409 }
      );
    }

    const roster = await prisma.roster.create({
      data: {
        month,
        year,
        shiftStart,
        shiftEnd,
        breakMinutes,
      },
    });

    return NextResponse.json(
      {
        success: true,
        message: "Monthly roster created successfully",
        data: roster,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Create roster error:", error);

    return NextResponse.json(
      { message: "Failed to create monthly roster" },
      { status: 500 }
    );
  }
}

// PUT: Manually replace an employee in a roster assignment (Admin only)
export async function PUT(request: Request) {
  try {
    const admin = await isAdmin();

    if (!admin) {
      return NextResponse.json(
        { message: "Forbidden. Admin access required." },
        { status: 403 }
      );
    }

    const body = await request.json();
    const { assignmentId, employeeId } = body;

    if (!assignmentId || !employeeId) {
      return NextResponse.json(
        { message: "Assignment ID and Employee ID are required" },
        { status: 400 }
      );
    }

    const result = await prisma.$transaction(async (tx) => {
      // 1. Find existing roster assignment
      const existing = await tx.rosterAssignment.findUnique({
        where: { id: assignmentId },
        include: {
          roster: true,
        },
      });

      if (!existing) {
        throw new Error("ASSIGNMENT_NOT_FOUND");
      }

      // 2. Only draft rosters can be edited
      if (existing.roster.status !== "DRAFT") {
        throw new Error("ROSTER_NOT_DRAFT");
      }

      // 3. Find replacement employee
      const employee = await tx.employee.findUnique({
        where: { id: employeeId },
        include: {
          weeklyOffs: true,
        },
      });

      if (!employee || employee.status !== "ACTIVE") {
        throw new Error("EMPLOYEE_NOT_ACTIVE");
      }

      // 4. Check employee's eligibility for this brand and process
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

      // 5. Check weekly off
      const dayNames = [
        "SUNDAY",
        "MONDAY",
        "TUESDAY",
        "WEDNESDAY",
        "THURSDAY",
        "FRIDAY",
        "SATURDAY",
      ];

      const dayOfWeek = dayNames[existing.date.getUTCDay()];

      if (
        employee.weeklyOffs.some(
          (off) => off.dayOfWeek === dayOfWeek
        )
      ) {
        throw new Error("EMPLOYEE_WEEKLY_OFF");
      }

      // 6. Check approved leave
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

      // 7. Check date-wise unavailability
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

      // 8. Check if employee already has another assignment that day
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

      // 9. Mark the replacement as a manual assignment
      const updated = await tx.rosterAssignment.update({
        where: { id: assignmentId },
        data: {
          employeeId,
          isManual: true,
          notes: "Manually replaced by admin",
        },
        include: {
          employee: {
            select: {
              id: true,
              employeeCode: true,
              fullName: true,
              email: true,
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

      return updated;
    });

    return NextResponse.json({
      success: true,
      message: "Employee replaced successfully",
      data: result,
    });
  } catch (error) {
    const errorMessages: Record<
      string,
      { message: string; status: number }
    > = {
      ASSIGNMENT_NOT_FOUND: {
        message: "Roster assignment not found",
        status: 404,
      },
      ROSTER_NOT_DRAFT: {
        message: "Published rosters cannot be edited",
        status: 409,
      },
      EMPLOYEE_NOT_ACTIVE: {
        message: "Selected employee is not active",
        status: 400,
      },
      EMPLOYEE_NOT_ELIGIBLE: {
        message: "Employee is not eligible for this brand and process",
        status: 400,
      },
      EMPLOYEE_WEEKLY_OFF: {
        message: "Selected employee has a weekly off on this date",
        status: 400,
      },
      EMPLOYEE_ON_LEAVE: {
        message: "Selected employee has approved leave on this date",
        status: 400,
      },
      EMPLOYEE_UNAVAILABLE: {
        message: "Selected employee is marked unavailable on this date",
        status: 400,
      },
      EMPLOYEE_ALREADY_ASSIGNED: {
        message: "Selected employee already has another assignment on this date",
        status: 409,
      },
    };

    const errorCode = error instanceof Error ? error.message : "";

    if (errorMessages[errorCode]) {
      const { message, status } = errorMessages[errorCode];

      return NextResponse.json({ message }, { status });
    }

    console.error("Replace roster employee error:", error);

    return NextResponse.json(
      { message: "Failed to replace roster employee" },
      { status: 500 }
    );
  }
}

// PATCH: Publish a generated draft roster (Admin only)
export async function PATCH(request: Request) {
  try {
    const admin = await isAdmin();

    if (!admin) {
      return NextResponse.json(
        { message: "Forbidden. Admin access required." },
        { status: 403 }
      );
    }

    const body = await request.json();
    const { rosterId } = body;

    if (typeof rosterId !== "string" || !rosterId.trim()) {
      return NextResponse.json(
        { message: "Roster ID is required" },
        { status: 400 }
      );
    }

    const result = await prisma.$transaction(async (tx) => {
      const roster = await tx.roster.findUnique({
        where: { id: rosterId },
        include: {
          _count: {
            select: { assignments: true },
          },
        },
      });

      if (!roster) {
        throw new Error("ROSTER_NOT_FOUND");
      }

      if (roster.status !== "DRAFT") {
        throw new Error("ROSTER_NOT_DRAFT");
      }

      if (!roster.generatedAt || roster._count.assignments === 0) {
        throw new Error("ROSTER_NOT_GENERATED");
      }

      const published = await tx.roster.update({
        where: { id: rosterId },
        data: {
          status: "PUBLISHED",
          publishedAt: new Date(),
        },
        include: {
          _count: {
            select: {
              assignments: true,
            },
          },
        },
      });

      return published;
    });

    return NextResponse.json({
      success: true,
      message: "Roster published successfully. It is now read-only.",
      data: result,
    });
  } catch (error) {
    const errorCode = error instanceof Error ? error.message : "";

    const errorMessages: Record<
      string,
      { message: string; status: number }
    > = {
      ROSTER_NOT_FOUND: {
        message: "Roster not found",
        status: 404,
      },
      ROSTER_NOT_DRAFT: {
        message: "This roster is already published and cannot be changed",
        status: 409,
      },
      ROSTER_NOT_GENERATED: {
        message: "Generate the roster before publishing it",
        status: 400,
      },
    };

    if (errorMessages[errorCode]) {
      const { message, status } = errorMessages[errorCode];
      return NextResponse.json({ message }, { status });
    }

    console.error("Publish roster error:", error);

    return NextResponse.json(
      { message: "Failed to publish roster" },
      { status: 500 }
    );
  }
}
