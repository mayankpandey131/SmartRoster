
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { AvailabilityStatus } from "@/app/generated/prisma/client";
import { getCurrentUserContext } from "@/lib/authorization";

// Validate date in YYYY-MM-DD format
function parseDate(value: unknown): Date | null {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value)
  ) {
    return null;
  }

  const date = new Date(`${value}T00:00:00.000Z`);

  if (
    Number.isNaN(date.getTime()) ||
    date.toISOString().slice(0, 10) !== value
  ) {
    return null;
  }

  return date;
}

const validStatuses = ["AVAILABLE", "UNAVAILABLE"];

// GET: Fetch availability according to user role
export async function GET(request: NextRequest) {
  try {
    const context = await getCurrentUserContext();

    if (!context) {
      return NextResponse.json(
        { message: "Unauthorized or employee account is not linked." },
        { status: 403 }
      );
    }

    const requestedEmployeeId =
      request.nextUrl.searchParams.get("employeeId");

    let whereCondition = {};

    if (context.role === "ADMIN") {
      // Admin can view all employees or filter by employee
      whereCondition = requestedEmployeeId
        ? { employeeId: requestedEmployeeId }
        : {};
    } else if (context.role === "POD_LEAD") {
      // Pod Lead can view only employees in their pod
      if (!context.pod) {
        return NextResponse.json(
          { message: "No pod assigned to this Pod Lead." },
          { status: 403 }
        );
      }

      whereCondition = {
        employee: {
          podId: context.pod.id,
        },
        ...(requestedEmployeeId
          ? { employeeId: requestedEmployeeId }
          : {}),
      };
    } else {
      // Employee can view only their own availability
      const ownEmployeeId = context.employee!.id;

      if (
        requestedEmployeeId &&
        requestedEmployeeId !== ownEmployeeId
      ) {
        return NextResponse.json(
          { message: "You can only view your own availability." },
          { status: 403 }
        );
      }

      whereCondition = {
        employeeId: ownEmployeeId,
      };
    }

    const availabilities =
      await prisma.employeeAvailability.findMany({
        where: whereCondition,
        include: {
          employee: {
            select: {
              id: true,
              employeeCode: true,
              fullName: true,
              status: true,
              pod: {
                select: {
                  name: true,
                },
              },
            },
          },
        },
        orderBy: {
          date: "asc",
        },
      });

    return NextResponse.json(availabilities);
  } catch (error) {
    console.error("GET availability error:", error);

    return NextResponse.json(
      { message: "Failed to fetch availability" },
      { status: 500 }
    );
  }
}

// POST: Add employee availability (Admin only)
export async function POST(request: NextRequest) {
  try {
    const context = await getCurrentUserContext();

    if (!context || context.role !== "ADMIN") {
      return NextResponse.json(
        { message: "Forbidden. Admin access required." },
        { status: 403 }
      );
    }

    const body = await request.json();

    const { employeeId, date, status, reason } = body;

    if (!employeeId || !date || !status) {
      return NextResponse.json(
        { message: "Employee, date and status are required" },
        { status: 400 }
      );
    }

    if (!validStatuses.includes(status)) {
      return NextResponse.json(
        { message: "Invalid availability status" },
        { status: 400 }
      );
    }

    const parsedDate = parseDate(date);

    if (!parsedDate) {
      return NextResponse.json(
        { message: "Invalid date. Use YYYY-MM-DD format" },
        { status: 400 }
      );
    }

    if (
      reason !== undefined &&
      reason !== null &&
      typeof reason !== "string"
    ) {
      return NextResponse.json(
        { message: "Reason must be a string" },
        { status: 400 }
      );
    }

    const employee = await prisma.employee.findUnique({
      where: { id: employeeId },
    });

    if (!employee || employee.status !== "ACTIVE") {
      return NextResponse.json(
        { message: "Active employee not found" },
        { status: 404 }
      );
    }

    const availability = await prisma.employeeAvailability.create({
      data: {
        employeeId,
        date: parsedDate,
        status: status as AvailabilityStatus,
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
        message: "Employee availability added successfully",
        availability,
      },
      { status: 201 }
    );
  } catch (error: unknown) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "P2002"
    ) {
      return NextResponse.json(
        {
          message:
            "Availability already exists for this employee on this date",
        },
        { status: 409 }
      );
    }

    console.error("POST availability error:", error);

    return NextResponse.json(
      { message: "Failed to add availability" },
      { status: 500 }
    );
  }
}

// PUT: Update employee availability (Admin only)
export async function PUT(request: NextRequest) {
  try {
    const context = await getCurrentUserContext();

    if (!context || context.role !== "ADMIN") {
      return NextResponse.json(
        { message: "Forbidden. Admin access required." },
        { status: 403 }
      );
    }

    const body = await request.json();

    const { id, date, status, reason } = body;

    if (!id || !date || !status) {
      return NextResponse.json(
        { message: "Availability ID, date and status are required" },
        { status: 400 }
      );
    }

    if (!validStatuses.includes(status)) {
      return NextResponse.json(
        { message: "Invalid availability status" },
        { status: 400 }
      );
    }

    const parsedDate = parseDate(date);

    if (!parsedDate) {
      return NextResponse.json(
        { message: "Invalid date. Use YYYY-MM-DD format" },
        { status: 400 }
      );
    }

    if (
      reason !== undefined &&
      reason !== null &&
      typeof reason !== "string"
    ) {
      return NextResponse.json(
        { message: "Reason must be a string" },
        { status: 400 }
      );
    }

    const availability = await prisma.employeeAvailability.update({
      where: { id },
      data: {
        date: parsedDate,
        status: status as AvailabilityStatus,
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

    return NextResponse.json({
      message: "Employee availability updated successfully",
      availability,
    });
  } catch (error: unknown) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error
    ) {
      if (error.code === "P2002") {
        return NextResponse.json(
          {
            message:
              "Availability already exists for this employee on this date",
          },
          { status: 409 }
        );
      }

      if (error.code === "P2025") {
        return NextResponse.json(
          { message: "Availability record not found" },
          { status: 404 }
        );
      }
    }

    console.error("PUT availability error:", error);

    return NextResponse.json(
      { message: "Failed to update availability" },
      { status: 500 }
    );
  }
}

// DELETE: Remove employee availability (Admin only)
export async function DELETE(request: NextRequest) {
  try {
    const context = await getCurrentUserContext();

    if (!context || context.role !== "ADMIN") {
      return NextResponse.json(
        { message: "Forbidden. Admin access required." },
        { status: 403 }
      );
    }

    const id = request.nextUrl.searchParams.get("id");

    if (!id) {
      return NextResponse.json(
        { message: "Availability ID is required" },
        { status: 400 }
      );
    }

    await prisma.employeeAvailability.delete({
      where: { id },
    });

    return NextResponse.json({
      message: "Employee availability deleted successfully",
    });
  } catch (error: unknown) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "P2025"
    ) {
      return NextResponse.json(
        { message: "Availability record not found" },
        { status: 404 }
      );
    }

    console.error("DELETE availability error:", error);

    return NextResponse.json(
      { message: "Failed to delete availability" },
      { status: 500 }
    );
  }
}
