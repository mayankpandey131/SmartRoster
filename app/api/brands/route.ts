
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

// GET: Fetch all brands (Logged-in users)
export async function GET() {
  try {
    const { userId } = await auth();

    if (!userId) {
      return NextResponse.json(
        { success: false, message: "Unauthorized. Please sign in." },
        { status: 401 }
      );
    }

    const brands = await prisma.brand.findMany({
      orderBy: {
        createdAt: "desc",
      },
    });

    return NextResponse.json({
      success: true,
      data: brands,
    });
  } catch (error) {
    console.error("Fetch brands error:", error);

    return NextResponse.json(
      { success: false, message: "Failed to fetch brands" },
      { status: 500 }
    );
  }
}

// POST: Create a brand (Admin only)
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
        { success: false, message: "Brand name is required" },
        { status: 400 }
      );
    }

    const existingBrand = await prisma.brand.findUnique({
      where: { name },
    });

    if (existingBrand) {
      return NextResponse.json(
        { success: false, message: "Brand already exists" },
        { status: 409 }
      );
    }

    const brand = await prisma.brand.create({
      data: {
        name,
        description,
      },
    });

    return NextResponse.json(
      {
        success: true,
        message: "Brand created successfully",
        data: brand,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Create brand error:", error);

    return NextResponse.json(
      { success: false, message: "Failed to create brand" },
      { status: 500 }
    );
  }
}

// PUT: Update a brand (Admin only)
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
        {
          success: false,
          message: "Brand ID and name are required",
        },
        { status: 400 }
      );
    }

    const existingBrand = await prisma.brand.findFirst({
      where: {
        name,
        NOT: { id },
      },
    });

    if (existingBrand) {
      return NextResponse.json(
        { success: false, message: "Another brand already uses this name" },
        { status: 409 }
      );
    }

    const updatedBrand = await prisma.brand.update({
      where: { id },
      data: {
        name,
        description,
      },
    });

    return NextResponse.json({
      success: true,
      message: "Brand updated successfully",
      data: updatedBrand,
    });
  } catch (error) {
    console.error("Update brand error:", error);

    return NextResponse.json(
      { success: false, message: "Unable to update brand" },
      { status: 500 }
    );
  }
}

// DELETE: Delete a brand (Admin only)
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

    if (!id) {
      const body = await request.json();
      id = body.id;
    }

    if (!id) {
      return NextResponse.json(
        { success: false, message: "Brand ID is required" },
        { status: 400 }
      );
    }

    const deletedBrand = await prisma.brand.delete({
      where: { id },
    });

    return NextResponse.json({
      success: true,
      message: "Brand deleted successfully",
      data: deletedBrand,
    });
  } catch (error) {
    console.error("Delete brand error:", error);

    return NextResponse.json(
      { success: false, message: "Unable to delete brand" },
      { status: 500 }
    );
  }
}
