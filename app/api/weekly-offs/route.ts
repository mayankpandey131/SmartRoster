
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { DayOfWeek } from "@/app/generated/prisma/client";
import { getCurrentUserContext } from "@/lib/authorization";

// All valid days
const validDays = [
  "MONDAY",
  "TUESDAY",
  "WEDNESDAY",
  "THURSDAY",
  "FRIDAY",
  "SATURDAY",
  "SUNDAY",
];

// GET: Fetch weekly offs according to user role
export async function GET() {
  try {
    const context = await getCurrentUserContext();

    if (!context) {
      return NextResponse.json(
        { message: "Unauthorized or employee account is not linked." },
        { status: 403 }
      );
    }

    let whereCondition = {};

    if (context.role === "ADMIN") {
      whereCondition = {};
    } else if (context.role === "POD_LEAD") {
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
      };
    } else {
      whereCondition = {
        employeeId: context.employee!.id,
      };
    }

    const weeklyOffs = await prisma.weeklyOff.findMany({
      where: whereCondition,
      include: {
        employee: {
          select: {
            id: true,
            employeeCode: true,
            fullName: true,
            email: true,
          },
        },
      },
      orderBy: {
        createdAt: "desc",
      },
    });

    return NextResponse.json(weeklyOffs);
  } catch (error) {
    console.error("GET weekly offs error:", error);

    return NextResponse.json(
      { message: "Failed to fetch weekly offs" },
      { status: 500 }
    );
  }
}

// POST: Add weekly off (Admin only)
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
    const { employeeId, dayOfWeek } = body;

    if (!employeeId || !dayOfWeek) {
      return NextResponse.json(
        { message: "Employee and day are required" },
        { status: 400 }
      );
    }

    if (!validDays.includes(dayOfWeek)) {
      return NextResponse.json(
        { message: "Invalid day of week" },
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

    const weeklyOff = await prisma.weeklyOff.create({
      data: {
        employeeId,
        dayOfWeek: dayOfWeek as DayOfWeek,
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
        message: "Weekly off added successfully",
        weeklyOff,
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
        { message: "This weekly off is already assigned to this employee" },
        { status: 409 }
      );
    }

    console.error("POST weekly off error:", error);

    return NextResponse.json(
      { message: "Failed to add weekly off" },
      { status: 500 }
    );
  }
}

// PUT: Update weekly off (Admin only)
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
    const { id, dayOfWeek } = body;

    if (!id || !dayOfWeek) {
      return NextResponse.json(
        { message: "Weekly off ID and day are required" },
        { status: 400 }
      );
    }

    if (!validDays.includes(dayOfWeek)) {
      return NextResponse.json(
        { message: "Invalid day of week" },
        { status: 400 }
      );
    }

    const weeklyOff = await prisma.weeklyOff.update({
      where: { id },
      data: {
        dayOfWeek: dayOfWeek as DayOfWeek,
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
      message: "Weekly off updated successfully",
      weeklyOff,
    });
  } catch (error: unknown) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "P2002"
    ) {
      return NextResponse.json(
        { message: "This weekly off already exists for this employee" },
        { status: 409 }
      );
    }

    console.error("PUT weekly off error:", error);

    return NextResponse.json(
      { message: "Failed to update weekly off" },
      { status: 500 }
    );
  }
}

// DELETE: Remove weekly off (Admin only)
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
        { message: "Weekly off ID is required" },
        { status: 400 }
      );
    }

    await prisma.weeklyOff.delete({
      where: { id },
    });

    return NextResponse.json({
      message: "Weekly off deleted successfully",
    });
  } catch (error) {
    console.error("DELETE weekly off error:", error);

    return NextResponse.json(
      { message: "Failed to delete weekly off" },
      { status: 500 }
    );
  }
}
