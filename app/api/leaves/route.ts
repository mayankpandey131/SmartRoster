
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUserContext } from "@/lib/authorization";

// GET: Fetch leave requests and roster conflicts according to role
export async function GET() {
  try {
    const context = await getCurrentUserContext();

    if (!context) {
      return NextResponse.json(
        {
          success: false,
          message: "Unauthorized or employee account is not linked.",
        },
        { status: 403 }
      );
    }

    let whereCondition = {};

    if (context.role === "ADMIN") {
      whereCondition = {};
    } else if (context.role === "POD_LEAD") {
      if (!context.pod) {
        return NextResponse.json(
          { success: false, message: "No pod assigned to this Pod Lead." },
          { status: 403 }
        );
      }

      whereCondition = {
        OR: [
          {
            employee: {
              podId: context.pod.id,
            },
          },
          {
            employeeId: context.employee!.id,
          },
        ],
      };
    } else {
      whereCondition = {
        employeeId: context.employee!.id,
      };
    }

    const leaves = await prisma.leaveRequest.findMany({
      where: whereCondition,
      include: {
        employee: {
          select: {
            id: true,
            employeeCode: true,
            fullName: true,
            email: true,
            pod: {
              select: {
                name: true,
              },
            },
          },
        },
      },
      orderBy: {
        createdAt: "desc",
      },
    });

    // Find roster conflicts for every approved leave.
    const data = await Promise.all(
      leaves.map(async (leave) => {
        let rosterConflicts: Array<{
          id: string;
          date: Date;
          rosterId: string;
          rosterStatus: "DRAFT" | "PUBLISHED";
          month: number;
          year: number;
          brand: { id: string; name: string };
          process: { id: string; name: string };
        }> = [];

        if (leave.status === "APPROVED") {
          const assignments = await prisma.rosterAssignment.findMany({
            where: {
              employeeId: leave.employeeId,
              date: {
                gte: leave.startDate,
                lte: leave.endDate,
              },
            },
            include: {
              roster: {
                select: {
                  id: true,
                  month: true,
                  year: true,
                  status: true,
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
            orderBy: {
              date: "asc",
            },
          });

          rosterConflicts = assignments.map((assignment) => ({
            id: assignment.id,
            date: assignment.date,
            rosterId: assignment.rosterId,
            rosterStatus: assignment.roster.status,
            month: assignment.roster.month,
            year: assignment.roster.year,
            brand: assignment.brand,
            process: assignment.process,
          }));
        }

        return {
          ...leave,
          rosterConflicts,
        };
      })
    );

    return NextResponse.json({
      success: true,
      data,
    });
  } catch (error) {
    console.error("Fetch leaves error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to fetch leaves",
      },
      { status: 500 }
    );
  }
}

// POST: Create leave request
export async function POST(request: Request) {
  try {
    const context = await getCurrentUserContext();

    if (!context) {
      return NextResponse.json(
        {
          success: false,
          message: "Unauthorized or employee account is not linked.",
        },
        { status: 403 }
      );
    }

    const body = await request.json();

    // Admin can select an employee.
    // Pod Lead and Employee can apply only for themselves.
    const employeeId =
      context.role === "ADMIN"
        ? body.employeeId
        : context.employee?.id;

    const { leaveType, startDate, endDate, reason } = body;

    if (!employeeId || !leaveType || !startDate || !endDate) {
      return NextResponse.json(
        {
          success: false,
          message: "Employee, leave type and dates are required",
        },
        { status: 400 }
      );
    }

    const validLeaveTypes = ["PLANNED", "SICK", "COMP_OFF"];

    if (!validLeaveTypes.includes(leaveType)) {
      return NextResponse.json(
        { success: false, message: "Invalid leave type" },
        { status: 400 }
      );
    }

    if (
      typeof startDate !== "string" ||
      typeof endDate !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(startDate) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(endDate)
    ) {
      return NextResponse.json(
        { success: false, message: "Invalid date format" },
        { status: 400 }
      );
    }

    const start = new Date(`${startDate}T00:00:00.000Z`);
    const end = new Date(`${endDate}T00:00:00.000Z`);

    if (
      Number.isNaN(start.getTime()) ||
      Number.isNaN(end.getTime()) ||
      start.toISOString().slice(0, 10) !== startDate ||
      end.toISOString().slice(0, 10) !== endDate ||
      end < start
    ) {
      return NextResponse.json(
        { success: false, message: "Invalid start or end date" },
        { status: 400 }
      );
    }

    const employee = await prisma.employee.findUnique({
      where: { id: employeeId },
    });

    if (!employee || employee.status !== "ACTIVE") {
      return NextResponse.json(
        { success: false, message: "Active employee not found" },
        { status: 404 }
      );
    }

    // Prevent overlapping pending or approved leaves.
    const overlappingLeave = await prisma.leaveRequest.findFirst({
      where: {
        employeeId,
        status: {
          in: ["PENDING", "APPROVED"],
        },
        startDate: {
          lte: end,
        },
        endDate: {
          gte: start,
        },
      },
    });

    if (overlappingLeave) {
      return NextResponse.json(
        {
          success: false,
          message: "This employee already has an overlapping leave request",
        },
        { status: 409 }
      );
    }

    const leave = await prisma.leaveRequest.create({
      data: {
        employeeId,
        leaveType,
        startDate: start,
        endDate: end,
        reason:
          typeof reason === "string"
            ? reason.trim() || null
            : null,
      },
      include: {
        employee: {
          select: {
            fullName: true,
            employeeCode: true,
          },
        },
      },
    });

    return NextResponse.json(
      {
        success: true,
        message: "Leave request created successfully",
        data: leave,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Create leave error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to create leave request",
      },
      { status: 500 }
    );
  }
}

// PUT: Only Admin can approve or reject leave
export async function PUT(request: Request) {
  try {
    const context = await getCurrentUserContext();

    if (!context || context.role !== "ADMIN") {
      return NextResponse.json(
        {
          success: false,
          message: "Forbidden. Only Admin can approve or reject leave requests.",
        },
        { status: 403 }
      );
    }

    const body = await request.json();
    const { id, status, adminNote } = body;

    if (
      typeof id !== "string" ||
      !["APPROVED", "REJECTED"].includes(status)
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Valid ID and status are required",
        },
        { status: 400 }
      );
    }

    const existingLeave = await prisma.leaveRequest.findUnique({
      where: { id },
      include: {
        employee: {
          select: {
            id: true,
            fullName: true,
            employeeCode: true,
          },
        },
      },
    });

    if (!existingLeave) {
      return NextResponse.json(
        { success: false, message: "Leave request not found" },
        { status: 404 }
      );
    }

    if (existingLeave.status !== "PENDING") {
      return NextResponse.json(
        {
          success: false,
          message: "Only pending requests can be reviewed",
        },
        { status: 409 }
      );
    }

    // Approve or reject the leave request.
    const updatedLeave = await prisma.leaveRequest.update({
      where: { id },
      data: {
        status,
        adminNote:
          typeof adminNote === "string"
            ? adminNote.trim() || null
            : null,
        reviewedAt: new Date(),
      },
    });

    // Find existing roster assignments within approved leave dates.
    let conflicts: Array<{
      id: string;
      date: Date;
      rosterId: string;
      rosterStatus: "DRAFT" | "PUBLISHED";
      month: number;
      year: number;
      brand: { id: string; name: string };
      process: { id: string; name: string };
    }> = [];

    if (status === "APPROVED") {
      const assignments = await prisma.rosterAssignment.findMany({
        where: {
          employeeId: existingLeave.employeeId,
          date: {
            gte: existingLeave.startDate,
            lte: existingLeave.endDate,
          },
        },
        include: {
          roster: {
            select: {
              id: true,
              month: true,
              year: true,
              status: true,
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
        orderBy: {
          date: "asc",
        },
      });

      conflicts = assignments.map((assignment) => ({
        id: assignment.id,
        date: assignment.date,
        rosterId: assignment.rosterId,
        rosterStatus: assignment.roster.status,
        month: assignment.roster.month,
        year: assignment.roster.year,
        brand: assignment.brand,
        process: assignment.process,
      }));
    }

    return NextResponse.json({
      success: true,
      message:
        status === "APPROVED"
          ? conflicts.length > 0
            ? "Leave approved successfully. Roster conflicts detected."
            : "Leave approved successfully. No roster conflicts found."
          : "Leave rejected successfully.",
      data: updatedLeave,
      hasRosterConflicts: conflicts.length > 0,
      conflictCount: conflicts.length,
      conflicts,
    });
  } catch (error) {
    console.error("Review leave error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Unable to review leave request",
      },
      { status: 500 }
    );
  }
}

// DELETE: Delete leave request (Admin only)
export async function DELETE(request: Request) {
  try {
    const context = await getCurrentUserContext();

    if (!context || context.role !== "ADMIN") {
      return NextResponse.json(
        {
          success: false,
          message: "Forbidden. Admin access required.",
        },
        { status: 403 }
      );
    }

    const url = new URL(request.url);
    const id = url.searchParams.get("id");

    if (!id) {
      return NextResponse.json(
        { success: false, message: "Leave ID is required" },
        { status: 400 }
      );
    }

    const existingLeave = await prisma.leaveRequest.findUnique({
      where: { id },
    });

    if (!existingLeave) {
      return NextResponse.json(
        { success: false, message: "Leave request not found" },
        { status: 404 }
      );
    }

    const deletedLeave = await prisma.leaveRequest.delete({
      where: { id },
    });

    return NextResponse.json({
      success: true,
      message: "Leave request deleted successfully",
      data: deletedLeave,
    });
  } catch (error) {
    console.error("Delete leave error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Unable to delete leave request",
      },
      { status: 500 }
    );
  }
}
