
import { NextResponse } from "next/server";
import { auth, currentUser } from "@clerk/nextjs/server";
import { prisma } from "@/lib/prisma";

type RouteContext = {
  params: Promise<{ id: string }>;
};

// Check Admin permission
async function isAdmin() {
  const { userId } = await auth();

  if (!userId) {
    return false;
  }

  const user = await currentUser();

  return user?.publicMetadata?.role === "admin";
}

// PATCH: Update employee (Admin only)
export async function PATCH(
  request: Request,
  { params }: RouteContext
) {
  try {
    const { userId } = await auth();

    if (!userId) {
      return NextResponse.json(
        { success: false, message: "Please sign in" },
        { status: 401 }
      );
    }

    if (!(await isAdmin())) {
      return NextResponse.json(
        { success: false, message: "Only Admin can update employees" },
        { status: 403 }
      );
    }

    const { id } = await params;
    const body = await request.json();

    const data: {
      fullName?: string;
      email?: string;
      phone?: string | null;
      status?: "ACTIVE" | "INACTIVE";
      podId?: string | null;
      clerkUserId?: string | null;
    } = {};

    if (body.fullName !== undefined) {
      if (
        typeof body.fullName !== "string" ||
        !body.fullName.trim()
      ) {
        return NextResponse.json(
          { success: false, message: "Name cannot be empty" },
          { status: 400 }
        );
      }

      data.fullName = body.fullName.trim();
    }

    if (body.email !== undefined) {
      if (
        typeof body.email !== "string" ||
        !body.email.trim()
      ) {
        return NextResponse.json(
          { success: false, message: "Invalid email" },
          { status: 400 }
        );
      }

      data.email = body.email.trim().toLowerCase();
    }

    if (body.phone !== undefined) {
      data.phone =
        typeof body.phone === "string"
          ? body.phone.trim() || null
          : null;
    }

    if (body.status !== undefined) {
      if (!["ACTIVE", "INACTIVE"].includes(body.status)) {
        return NextResponse.json(
          { success: false, message: "Invalid employee status" },
          { status: 400 }
        );
      }

      data.status = body.status;
    }

    if (body.podId !== undefined) {
      data.podId = body.podId || null;
    }

    // Clerk account mapping
    // Send null or empty string to unlink an account
    if (body.clerkUserId !== undefined) {
      if (
        body.clerkUserId !== null &&
        typeof body.clerkUserId !== "string"
      ) {
        return NextResponse.json(
          { success: false, message: "Invalid Clerk User ID" },
          { status: 400 }
        );
      }

      const clerkUserId =
        typeof body.clerkUserId === "string"
          ? body.clerkUserId.trim() || null
          : null;

      // Check if this Clerk account is already linked
      if (clerkUserId) {
        const existingEmployee = await prisma.employee.findUnique({
          where: {
            clerkUserId,
          },
        });

        if (existingEmployee && existingEmployee.id !== id) {
          return NextResponse.json(
            {
              success: false,
              message: "This Clerk account is already linked to another employee.",
            },
            { status: 409 }
          );
        }
      }

      data.clerkUserId = clerkUserId;
    }

    if (Object.keys(data).length === 0) {
      return NextResponse.json(
        { success: false, message: "No fields provided" },
        { status: 400 }
      );
    }

    const employee = await prisma.employee.update({
      where: { id },
      data,
      include: { pod: true },
    });

    return NextResponse.json({
      success: true,
      message: "Employee updated successfully",
      data: employee,
    });
  } catch (error) {
    console.error("Update employee error:", error);

    return NextResponse.json(
      { success: false, message: "Failed to update employee" },
      { status: 500 }
    );
  }
}

// DELETE: Delete employee (Admin only)
export async function DELETE(
  request: Request,
  { params }: RouteContext
) {
  try {
    const { userId } = await auth();

    if (!userId) {
      return NextResponse.json(
        { success: false, message: "Please sign in" },
        { status: 401 }
      );
    }

    if (!(await isAdmin())) {
      return NextResponse.json(
        { success: false, message: "Only Admin can delete employees" },
        { status: 403 }
      );
    }

    const { id } = await params;

    await prisma.employee.delete({
      where: { id },
    });

    return NextResponse.json({
      success: true,
      message: "Employee deleted successfully",
    });
  } catch (error) {
    console.error("Delete employee error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to delete employee",
      },
      { status: 500 }
    );
  }
}
