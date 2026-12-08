
import { NextResponse } from "next/server";
import { auth, currentUser } from "@clerk/nextjs/server";
import { prisma } from "@/lib/prisma";

// Check whether the current user is Admin
async function isAdmin() {
  const { userId } = await auth();

  if (!userId) return false;

  const user = await currentUser();

  return user?.publicMetadata?.role === "admin";
}

// GET: Fetch all assignments (Logged-in users)
export async function GET() {
  try {
    const { userId } = await auth();

    if (!userId) {
      return NextResponse.json(
        { success: false, message: "Unauthorized. Please sign in." },
        { status: 401 }
      );
    }

    const assignments = await prisma.assignment.findMany({
      include: {
        employee: true,
        brand: true,
        process: true,
      },
      orderBy: {
        createdAt: "desc",
      },
    });

    return NextResponse.json({
      success: true,
      data: assignments,
    });
  } catch (error) {
    console.error("Fetch assignments error:", error);

    return NextResponse.json(
      { success: false, message: "Failed to fetch assignments" },
      { status: 500 }
    );
  }
}

// POST: Create assignment (Admin only)
export async function POST(request: Request) {
  try {
    const admin = await isAdmin();

    if (!admin) {
      return NextResponse.json(
        { success: false, message: "Forbidden. Admin access required." },
        { status: 403 }
      );
    }

    const body = await request.json();

    const { employeeId, brandId, processId } = body;

    if (!employeeId || !brandId || !processId) {
      return NextResponse.json(
        {
          success: false,
          message: "Employee, brand and process are required",
        },
        { status: 400 }
      );
    }

    const assignment = await prisma.assignment.create({
      data: {
        employeeId,
        brandId,
        processId,
      },
      include: {
        employee: true,
        brand: true,
        process: true,
      },
    });

    return NextResponse.json(
      {
        success: true,
        message: "Assignment created successfully",
        data: assignment,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Create assignment error:", error);

    if (
      error &&
      typeof error === "object" &&
      "code" in error &&
      error.code === "P2002"
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "This assignment already exists",
        },
        { status: 409 }
      );
    }

    if (
      error &&
      typeof error === "object" &&
      "code" in error &&
      error.code === "P2003"
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid employee, brand or process",
        },
        { status: 400 }
      );
    }

    return NextResponse.json(
      { success: false, message: "Failed to create assignment" },
      { status: 500 }
    );
  }
}

// PUT: Update assignment (Admin only)
export async function PUT(request: Request) {
  try {
    const admin = await isAdmin();

    if (!admin) {
      return NextResponse.json(
        { success: false, message: "Forbidden. Admin access required." },
        { status: 403 }
      );
    }

    const body = await request.json();

    const { id, employeeId, brandId, processId } = body;

    if (!id || !employeeId || !brandId || !processId) {
      return NextResponse.json(
        {
          success: false,
          message: "All assignment fields are required",
        },
        { status: 400 }
      );
    }

    const assignment = await prisma.assignment.update({
      where: { id },
      data: {
        employeeId,
        brandId,
        processId,
      },
      include: {
        employee: true,
        brand: true,
        process: true,
      },
    });

    return NextResponse.json({
      success: true,
      message: "Assignment updated successfully",
      data: assignment,
    });
  } catch (error) {
    console.error("Update assignment error:", error);

    if (
      error &&
      typeof error === "object" &&
      "code" in error &&
      error.code === "P2002"
    ) {
      return NextResponse.json(
        { success: false, message: "This assignment already exists" },
        { status: 409 }
      );
    }

    if (
      error &&
      typeof error === "object" &&
      "code" in error &&
      error.code === "P2025"
    ) {
      return NextResponse.json(
        { success: false, message: "Assignment not found" },
        { status: 404 }
      );
    }

    return NextResponse.json(
      { success: false, message: "Unable to update assignment" },
      { status: 500 }
    );
  }
}

// DELETE: Delete assignment (Admin only)
export async function DELETE(request: Request) {
  try {
    const admin = await isAdmin();

    if (!admin) {
      return NextResponse.json(
        { success: false, message: "Forbidden. Admin access required." },
        { status: 403 }
      );
    }

    const { id } = await request.json();

    if (!id) {
      return NextResponse.json(
        { success: false, message: "Assignment ID is required" },
        { status: 400 }
      );
    }

    const deletedAssignment = await prisma.assignment.delete({
      where: { id },
    });

    return NextResponse.json({
      success: true,
      message: "Assignment deleted successfully",
      data: deletedAssignment,
    });
  } catch (error) {
    console.error("Delete assignment error:", error);

    if (
      error &&
      typeof error === "object" &&
      "code" in error &&
      error.code === "P2025"
    ) {
      return NextResponse.json(
        { success: false, message: "Assignment not found" },
        { status: 404 }
      );
    }

    return NextResponse.json(
      { success: false, message: "Unable to delete assignment" },
      { status: 500 }
    );
  }
}
