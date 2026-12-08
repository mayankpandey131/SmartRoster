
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

// GET: Fetch all pods (Logged-in users)
export async function GET() {
  try {
    const { userId } = await auth();

    if (!userId) {
      return NextResponse.json(
        { success: false, message: "Unauthorized. Please sign in." },
        { status: 401 }
      );
    }

    const pods = await prisma.pod.findMany({
      include: {
        podLead: {
          select: {
            id: true,
            employeeCode: true,
            fullName: true,
            email: true,
          },
        },
        _count: {
          select: {
            employees: true,
          },
        },
      },
      orderBy: {
        createdAt: "desc",
      },
    });

    return NextResponse.json({
      success: true,
      data: pods,
    });
  } catch (error) {
    console.error("Fetch pods error:", error);

    return NextResponse.json(
      { success: false, message: "Failed to fetch pods" },
      { status: 500 }
    );
  }
}

// POST: Create a new pod (Admin only)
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

    const name = body.name?.trim();
    const description = body.description?.trim() || null;

    if (!name) {
      return NextResponse.json(
        { success: false, message: "Pod name is required" },
        { status: 400 }
      );
    }

    const pod = await prisma.pod.create({
      data: {
        name,
        description,
      },
      include: {
        podLead: true,
      },
    });

    return NextResponse.json(
      {
        success: true,
        message: "Pod created successfully",
        data: pod,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Create pod error:", error);

    return NextResponse.json(
      { success: false, message: "Failed to create pod" },
      { status: 500 }
    );
  }
}

// PUT: Update pod details and Pod Lead (Admin only)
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

    const { id, name, description } = body;

    if (!id) {
      return NextResponse.json(
        { success: false, message: "Pod ID is required" },
        { status: 400 }
      );
    }

    // Build update data
    const data: {
      name?: string;
      description?: string | null;
      podLead?: {
        connect: { id: string };
      } | {
        disconnect: true;
      };
    } = {};

    if (name !== undefined) {
      if (typeof name !== "string" || !name.trim()) {
        return NextResponse.json(
          { success: false, message: "Pod name cannot be empty" },
          { status: 400 }
        );
      }

      data.name = name.trim();
    }

    if (description !== undefined) {
      data.description =
        typeof description === "string"
          ? description.trim() || null
          : null;
    }

    // Pod Lead assignment
    // Send employee ID to assign a lead.
    // Send null or empty string to remove the lead.
    if (body.podLeadId !== undefined) {
      if (
        body.podLeadId !== null &&
        typeof body.podLeadId !== "string"
      ) {
        return NextResponse.json(
          { success: false, message: "Invalid Pod Lead ID" },
          { status: 400 }
        );
      }

      const podLeadId =
        typeof body.podLeadId === "string"
          ? body.podLeadId.trim()
          : null;

      if (podLeadId) {
        const employee = await prisma.employee.findUnique({
          where: { id: podLeadId },
          select: {
            id: true,
            status: true,
            podId: true,
          },
        });

        if (!employee || employee.status !== "ACTIVE") {
          return NextResponse.json(
            {
              success: false,
              message: "Pod Lead must be an active employee.",
            },
            { status: 400 }
          );
        }

        if (employee.podId !== id) {
          return NextResponse.json(
            {
              success: false,
              message: "Pod Lead must belong to this pod. Assign the employee to this pod first.",
            },
            { status: 400 }
          );
        }

        // One employee can lead only one pod
        const existingLead = await prisma.pod.findFirst({
          where: {
            podLeadId,
            NOT: { id },
          },
        });

        if (existingLead) {
          return NextResponse.json(
            {
              success: false,
              message: "This employee is already a lead of another pod.",
            },
            { status: 409 }
          );
        }

        data.podLead = {
          connect: { id: podLeadId },
        };
      } else {
        data.podLead = {
          disconnect: true,
        };
      }
    }

    if (Object.keys(data).length === 0) {
      return NextResponse.json(
        { success: false, message: "No fields provided" },
        { status: 400 }
      );
    }

    const updatedPod = await prisma.pod.update({
      where: { id },
      data,
      include: {
        podLead: {
          select: {
            id: true,
            employeeCode: true,
            fullName: true,
            email: true,
          },
        },
        _count: {
          select: {
            employees: true,
          },
        },
      },
    });

    return NextResponse.json({
      success: true,
      message: "Pod updated successfully",
      data: updatedPod,
    });
  } catch (error) {
    console.error("Update pod error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Unable to update pod",
      },
      { status: 500 }
    );
  }
}

// DELETE: Delete a pod (Admin only)
export async function DELETE(request: Request) {
  try {
    const admin = await isAdmin();

    if (!admin) {
      return NextResponse.json(
        { success: false, message: "Forbidden. Admin access required." },
        { status: 403 }
      );
    }

    const url = new URL(request.url);
    let id = url.searchParams.get("id");

    // Also support ID sent through JSON body
    if (!id) {
      const body = await request.json();
      id = body.id;
    }

    if (!id) {
      return NextResponse.json(
        { success: false, message: "Pod ID is required" },
        { status: 400 }
      );
    }

    // Check whether employees are assigned to this pod
    const employeeCount = await prisma.employee.count({
      where: {
        podId: id,
      },
    });

    if (employeeCount > 0) {
      return NextResponse.json(
        {
          success: false,
          message:
            "Cannot delete this pod because employees are assigned to it.",
        },
        { status: 409 }
      );
    }

    const deletedPod = await prisma.pod.delete({
      where: { id },
    });

    return NextResponse.json({
      success: true,
      message: "Pod deleted successfully",
      data: deletedPod,
    });
  } catch (error) {
    console.error("Delete pod error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Unable to delete pod",
      },
      { status: 500 }
    );
  }
}
