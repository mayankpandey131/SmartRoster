
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUserContext } from "@/lib/authorization";

// Validate YYYY-MM-DD and convert to UTC date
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

// GET: Fetch holidays (All authenticated roles)
export async function GET() {
  try {
    const context = await getCurrentUserContext();

    if (!context) {
      return NextResponse.json(
        { message: "Unauthorized or employee account is not linked." },
        { status: 403 }
      );
    }

    const holidays = await prisma.holiday.findMany({
      orderBy: {
        date: "asc",
      },
    });

    return NextResponse.json(holidays);
  } catch (error) {
    console.error("GET holidays error:", error);

    return NextResponse.json(
      { message: "Failed to fetch holidays" },
      { status: 500 }
    );
  }
}

// POST: Add a new holiday (Admin only)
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
    const { name, date, description } = body;

    if (
      typeof name !== "string" ||
      !name.trim() ||
      !date
    ) {
      return NextResponse.json(
        { message: "Holiday name and date are required" },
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
      description !== undefined &&
      description !== null &&
      typeof description !== "string"
    ) {
      return NextResponse.json(
        { message: "Description must be a string" },
        { status: 400 }
      );
    }

    const holiday = await prisma.holiday.create({
      data: {
        name: name.trim(),
        date: parsedDate,
        description:
          typeof description === "string"
            ? description.trim() || null
            : null,
      },
    });

    return NextResponse.json(
      {
        message: "Holiday added successfully",
        holiday,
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
        { message: "A holiday already exists on this date" },
        { status: 409 }
      );
    }

    console.error("POST holiday error:", error);

    return NextResponse.json(
      { message: "Failed to add holiday" },
      { status: 500 }
    );
  }
}

// PUT: Update an existing holiday (Admin only)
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
    const { id, name, date, description } = body;

    if (!id || typeof id !== "string") {
      return NextResponse.json(
        { message: "Holiday ID is required" },
        { status: 400 }
      );
    }

    if (
      typeof name !== "string" ||
      !name.trim() ||
      !date
    ) {
      return NextResponse.json(
        { message: "Holiday name and date are required" },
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
      description !== undefined &&
      description !== null &&
      typeof description !== "string"
    ) {
      return NextResponse.json(
        { message: "Description must be a string" },
        { status: 400 }
      );
    }

    const holiday = await prisma.holiday.update({
      where: { id },
      data: {
        name: name.trim(),
        date: parsedDate,
        description:
          typeof description === "string"
            ? description.trim() || null
            : null,
      },
    });

    return NextResponse.json({
      message: "Holiday updated successfully",
      holiday,
    });
  } catch (error: unknown) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error
    ) {
      if (error.code === "P2002") {
        return NextResponse.json(
          { message: "A holiday already exists on this date" },
          { status: 409 }
        );
      }

      if (error.code === "P2025") {
        return NextResponse.json(
          { message: "Holiday not found" },
          { status: 404 }
        );
      }
    }

    console.error("PUT holiday error:", error);

    return NextResponse.json(
      { message: "Failed to update holiday" },
      { status: 500 }
    );
  }
}

// DELETE: Remove a holiday (Admin only)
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
        { message: "Holiday ID is required" },
        { status: 400 }
      );
    }

    await prisma.holiday.delete({
      where: { id },
    });

    return NextResponse.json({
      message: "Holiday deleted successfully",
    });
  } catch (error: unknown) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "P2025"
    ) {
      return NextResponse.json(
        { message: "Holiday not found" },
        { status: 404 }
      );
    }

    console.error("DELETE holiday error:", error);

    return NextResponse.json(
      { message: "Failed to delete holiday" },
      { status: 500 }
    );
  }
}
