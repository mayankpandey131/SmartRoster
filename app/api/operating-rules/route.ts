
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { DayOfWeek } from "@/app/generated/prisma/client";
import { getCurrentUserContext } from "@/lib/authorization";

// Check whether current user is Admin
async function isAdmin() {
  const user = await getCurrentUserContext();
  return user?.role === "ADMIN";
}

const validDays = [
  "MONDAY",
  "TUESDAY",
  "WEDNESDAY",
  "THURSDAY",
  "FRIDAY",
  "SATURDAY",
  "SUNDAY",
];

function isValidRule(data: {
  dayOfWeek: unknown;
  isOperating: unknown;
  minimumStaff: unknown;
  operatesOnHolidays: unknown;
}) {
  return (
    typeof data.dayOfWeek === "string" &&
    validDays.includes(data.dayOfWeek) &&
    typeof data.isOperating === "boolean" &&
    Number.isInteger(data.minimumStaff) &&
    (data.minimumStaff as number) >= 0 &&
    typeof data.operatesOnHolidays === "boolean" &&
    (data.isOperating || data.minimumStaff === 0)
  );
}

// GET: All authorized users can view operating rules
export async function GET(request: NextRequest) {
  try {
    const user = await getCurrentUserContext();

    if (!user) {
      return NextResponse.json(
        { message: "Forbidden. Valid employee account required." },
        { status: 403 }
      );
    }

    const brandId = request.nextUrl.searchParams.get("brandId");
    const processId = request.nextUrl.searchParams.get("processId");

    const rules = await prisma.operatingRule.findMany({
      where: {
        ...(brandId ? { brandId } : {}),
        ...(processId ? { processId } : {}),
      },
      include: {
        brand: {
          select: {
            id: true,
            name: true,
          },
        },
        process: {
          select: {
            id: true,
            name: true,
          },
        },
      },
      orderBy: [
        { brand: { name: "asc" } },
        { process: { name: "asc" } },
        { dayOfWeek: "asc" },
      ],
    });

    return NextResponse.json(rules);
  } catch (error) {
    console.error("GET operating rules error:", error);

    return NextResponse.json(
      { message: "Failed to fetch operating rules" },
      { status: 500 }
    );
  }
}

// POST: Admin only
export async function POST(request: NextRequest) {
  try {
    const admin = await isAdmin();

    if (!admin) {
      return NextResponse.json(
        { message: "Forbidden. Admin access required." },
        { status: 403 }
      );
    }

    const body = await request.json();

    const {
      brandId,
      processId,
      dayOfWeek,
      isOperating,
      minimumStaff,
      operatesOnHolidays,
    } = body;

    if (!brandId || !processId) {
      return NextResponse.json(
        { message: "Brand and process are required" },
        { status: 400 }
      );
    }

    if (
      !isValidRule({
        dayOfWeek,
        isOperating,
        minimumStaff,
        operatesOnHolidays,
      })
    ) {
      return NextResponse.json(
        {
          message:
            "Invalid rule. Check day, operating status, minimum staff and holiday setting. Minimum staff must be 0 when not operating.",
        },
        { status: 400 }
      );
    }

    const [brand, process] = await Promise.all([
      prisma.brand.findUnique({ where: { id: brandId } }),
      prisma.process.findUnique({ where: { id: processId } }),
    ]);

    if (!brand) {
      return NextResponse.json(
        { message: "Brand not found" },
        { status: 404 }
      );
    }

    if (!process) {
      return NextResponse.json(
        { message: "Process not found" },
        { status: 404 }
      );
    }

    const rule = await prisma.operatingRule.create({
      data: {
        brandId,
        processId,
        dayOfWeek: dayOfWeek as DayOfWeek,
        isOperating,
        minimumStaff,
        operatesOnHolidays,
      },
      include: {
        brand: { select: { name: true } },
        process: { select: { name: true } },
      },
    });

    return NextResponse.json(
      {
        message: "Operating rule created successfully",
        rule,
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
        { message: "Rule already exists for this brand, process and day" },
        { status: 409 }
      );
    }

    console.error("POST operating rule error:", error);

    return NextResponse.json(
      { message: "Failed to create operating rule" },
      { status: 500 }
    );
  }
}

// PUT: Admin only
export async function PUT(request: NextRequest) {
  try {
    const admin = await isAdmin();

    if (!admin) {
      return NextResponse.json(
        { message: "Forbidden. Admin access required." },
        { status: 403 }
      );
    }

    const body = await request.json();

    const {
      id,
      dayOfWeek,
      isOperating,
      minimumStaff,
      operatesOnHolidays,
    } = body;

    if (!id || typeof id !== "string") {
      return NextResponse.json(
        { message: "Operating rule ID is required" },
        { status: 400 }
      );
    }

    if (
      !isValidRule({
        dayOfWeek,
        isOperating,
        minimumStaff,
        operatesOnHolidays,
      })
    ) {
      return NextResponse.json(
        {
          message:
            "Invalid rule. Check day, operating status, minimum staff and holiday setting. Minimum staff must be 0 when not operating.",
        },
        { status: 400 }
      );
    }

    const rule = await prisma.operatingRule.update({
      where: { id },
      data: {
        dayOfWeek: dayOfWeek as DayOfWeek,
        isOperating,
        minimumStaff,
        operatesOnHolidays,
      },
      include: {
        brand: { select: { name: true } },
        process: { select: { name: true } },
      },
    });

    return NextResponse.json({
      message: "Operating rule updated successfully",
      rule,
    });
  } catch (error: unknown) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error
    ) {
      if (error.code === "P2002") {
        return NextResponse.json(
          { message: "Rule already exists for this brand, process and day" },
          { status: 409 }
        );
      }

      if (error.code === "P2025") {
        return NextResponse.json(
          { message: "Operating rule not found" },
          { status: 404 }
        );
      }
    }

    console.error("PUT operating rule error:", error);

    return NextResponse.json(
      { message: "Failed to update operating rule" },
      { status: 500 }
    );
  }
}

// DELETE: Admin only
export async function DELETE(request: NextRequest) {
  try {
    const admin = await isAdmin();

    if (!admin) {
      return NextResponse.json(
        { message: "Forbidden. Admin access required." },
        { status: 403 }
      );
    }

    const id = request.nextUrl.searchParams.get("id");

    if (!id) {
      return NextResponse.json(
        { message: "Operating rule ID is required" },
        { status: 400 }
      );
    }

    await prisma.operatingRule.delete({
      where: { id },
    });

    return NextResponse.json({
      message: "Operating rule deleted successfully",
    });
  } catch (error: unknown) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "P2025"
    ) {
      return NextResponse.json(
        { message: "Operating rule not found" },
        { status: 404 }
      );
    }

    console.error("DELETE operating rule error:", error);

    return NextResponse.json(
      { message: "Failed to delete operating rule" },
      { status: 500 }
    );
  }
}
