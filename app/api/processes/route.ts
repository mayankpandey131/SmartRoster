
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

// GET: Fetch all processes (Logged-in users)
export async function GET() {
  try {
    const { userId } = await auth();

    if (!userId) {
      return NextResponse.json(
        { success: false, message: "Unauthorized. Please sign in." },
        { status: 401 }
      );
    }

    const processes = await prisma.process.findMany({
      orderBy: {
        createdAt: "desc",
      },
    });

    return NextResponse.json({
      success: true,
      data: processes,
    });
  } catch (error) {
    console.error("Fetch processes error:", error);

    return NextResponse.json(
      { success: false, message: "Failed to fetch processes" },
      { status: 500 }
    );
  }
}

// POST: Create process (Admin only)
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
        { success: false, message: "Process name is required" },
        { status: 400 }
      );
    }

    const existingProcess = await prisma.process.findUnique({
      where: { name },
    });

    if (existingProcess) {
      return NextResponse.json(
        { success: false, message: "Process already exists" },
        { status: 409 }
      );
    }

    const process = await prisma.process.create({
      data: { name, description },
    });

    return NextResponse.json(
      {
        success: true,
        message: "Process created successfully",
        data: process,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Create process error:", error);

    return NextResponse.json(
      { success: false, message: "Failed to create process" },
      { status: 500 }
    );
  }
}

// PUT: Update process (Admin only)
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

    const { id } = body;
    const name = body.name?.trim();
    const description = body.description?.trim() || null;

    if (!id || !name) {
      return NextResponse.json(
        { success: false, message: "Process ID and name are required" },
        { status: 400 }
      );
    }

    const existingProcess = await prisma.process.findFirst({
      where: {
        name,
        NOT: { id },
      },
    });

    if (existingProcess) {
      return NextResponse.json(
        { success: false, message: "Another process already uses this name" },
        { status: 409 }
      );
    }

    const updatedProcess = await prisma.process.update({
      where: { id },
      data: { name, description },
    });

    return NextResponse.json({
      success: true,
      message: "Process updated successfully",
      data: updatedProcess,
    });
  } catch (error) {
    console.error("Update process error:", error);

    return NextResponse.json(
      { success: false, message: "Unable to update process" },
      { status: 500 }
    );
  }
}

// DELETE: Delete process (Admin only)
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
    const id = url.searchParams.get("id");

    if (!id) {
      return NextResponse.json(
        { success: false, message: "Process ID is required" },
        { status: 400 }
      );
    }

    const deletedProcess = await prisma.process.delete({
      where: { id },
    });

    return NextResponse.json({
      success: true,
      message: "Process deleted successfully",
      data: deletedProcess,
    });
  } catch (error) {
    console.error("Delete process error:", error);

    return NextResponse.json(
      { success: false, message: "Unable to delete process" },
      { status: 500 }
    );
  }
}
