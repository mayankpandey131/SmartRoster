
import { NextResponse } from "next/server";
import { auth, currentUser } from "@clerk/nextjs/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUserContext } from "@/lib/authorization";

// Check whether the logged-in user is an admin
async function isAdmin() {
  const { userId } = await auth();

  if (!userId) return false;

  const user = await currentUser();

  return user?.publicMetadata?.role === "admin";
}

// GET: Role-based employee data access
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
      // Admin can view all employees
      whereCondition = {};
    } else if (context.role === "POD_LEAD") {
      // Pod Lead can view employees belonging to their pod
      if (!context.pod) {
        return NextResponse.json(
          { success: false, message: "No pod assigned to this Pod Lead." },
          { status: 403 }
        );
      }

      whereCondition = {
        podId: context.pod.id,
      };
    } else if (context.role === "EMPLOYEE") {
      // Employee can view only their own profile
      whereCondition = {
        id: context.employee?.id,
      };
    }

    const employees = await prisma.employee.findMany({
      where: whereCondition,
      include: {
        pod: true,
      },
      orderBy: {
        createdAt: "desc",
      },
    });

    return NextResponse.json({
      success: true,
      data: employees,
    });
  } catch (error) {
    console.error("Fetch employees error:", error);

    return NextResponse.json(
      { success: false, message: "Failed to fetch employees" },
      { status: 500 }
    );
  }
}

// POST: Create employee (Admin only)
export async function POST(request: Request) {
  try {
    const admin = await isAdmin();

    if (!admin) {
      return NextResponse.json(
        {
          success: false,
          message: "Forbidden. Only admins can create employees.",
        },
        { status: 403 }
      );
    }

    const body = await request.json();

    const employeeCode = body.employeeCode?.trim();
    const fullName = body.fullName?.trim();
    const email = body.email?.trim().toLowerCase();
    const phone = body.phone?.trim() || null;
    const podId = body.podId || null;

    const clerkUserId =
      typeof body.clerkUserId === "string" &&
      body.clerkUserId.trim()
        ? body.clerkUserId.trim()
        : null;

    if (!employeeCode || !fullName || !email) {
      return NextResponse.json(
        {
          success: false,
          message: "Employee code, name and email are required",
        },
        { status: 400 }
      );
    }

    if (clerkUserId) {
      const existingClerkUser = await prisma.employee.findUnique({
        where: { clerkUserId },
      });

      if (existingClerkUser) {
        return NextResponse.json(
          {
            success: false,
            message: "This Clerk account is already linked to another employee.",
          },
          { status: 409 }
        );
      }
    }

    const employee = await prisma.employee.create({
      data: {
        employeeCode,
        fullName,
        email,
        phone,
        podId,
        clerkUserId,
      },
      include: {
        pod: true,
      },
    });

    return NextResponse.json(
      {
        success: true,
        message: "Employee created successfully",
        data: employee,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Create employee error:", error);

    return NextResponse.json(
      {
        success: false,
        message:
          "Failed to create employee. Check whether the employee code, email or Clerk User ID already exists, and whether the Pod ID is valid.",
      },
      { status: 400 }
    );
  }
}
