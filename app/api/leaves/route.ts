
import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUserContext } from "@/lib/authorization";

// GET: Fetch leave requests according to user role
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
      // Admin can view all leave requests
      whereCondition = {};
    } else if (context.role === "POD_LEAD") {
      // Pod Lead can view leaves of their own pod
      if (!context.pod) {
        return NextResponse.json(
          { success: false, message: "No pod assigned to this Pod Lead." },
          { status: 403 }
        );
      }

      whereCondition = {
        employee: {
          podId: context.pod.id,
        },
      };
    } else {
      // Employee can view only their own leaves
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

    return NextResponse.json({
      success: true,
      data: leaves,
    });
  } catch (error) {
    console.error("Fetch leaves error:", error);

    return NextResponse.json(
      { success: false, message: "Failed to fetch leaves" },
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

    // Prevent overlapping pending or approved leaves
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
      { success: false, message: "Failed to create leave request" },
      { status: 500 }
    );
  }
}

// PUT: Approve or reject leave (Admin or relevant Pod Lead)
export async function PUT(request: Request) {
  try {
    const context = await getCurrentUserContext();

    if (!context) {
      return NextResponse.json(
        { success: false, message: "Unauthorized" },
        { status: 403 }
      );
    }

    if (context.role === "EMPLOYEE") {
      return NextResponse.json(
        {
          success: false,
          message: "Employees cannot approve or reject leave requests.",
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
        { success: false, message: "Valid ID and status are required" },
        { status: 400 }
      );
    }

    const existingLeave = await prisma.leaveRequest.findUnique({
      where: { id },
      include: {
        employee: {
          select: {
            id: true,
            podId: true,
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

    // A user must not approve or reject their own leave.
    const { userId } = await auth();

    const linkedEmployee = userId
      ? await prisma.employee.findUnique({
          where: { clerkUserId: userId },
          select: { id: true },
        })
      : null;

    if (linkedEmployee?.id === existingLeave.employeeId) {
      return NextResponse.json(
        {
          success: false,
          message: "You cannot approve or reject your own leave request.",
        },
        { status: 403 }
      );
    }

    // Pod Lead can review only their own pod's leave requests
    if (context.role === "POD_LEAD") {
      if (
        !context.pod ||
        existingLeave.employee.podId !== context.pod.id
      ) {
        return NextResponse.json(
          {
            success: false,
            message: "You can review leave requests only from your own pod.",
          },
          { status: 403 }
        );
      }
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

    return NextResponse.json({
      success: true,
      message: `Leave request ${status.toLowerCase()} successfully`,
      data: updatedLeave,
    });
  } catch (error) {
    console.error("Review leave error:", error);

    return NextResponse.json(
      { success: false, message: "Unable to review leave request" },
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
        { success: false, message: "Forbidden. Admin access required." },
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
      { success: false, message: "Unable to delete leave request" },
      { status: 500 }
    );
  }
}
