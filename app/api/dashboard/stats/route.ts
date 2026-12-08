
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    const [
      totalEmployees,
      activeEmployees,
      totalPods,
    ] = await Promise.all([
      prisma.employee.count(),
      prisma.employee.count({
        where: { status: "ACTIVE" },
      }),
      prisma.pod.count(),
    ]);

    return NextResponse.json({
      success: true,
      data: {
        totalEmployees,
        activeEmployees,
        totalPods,
      },
    });
  } catch (error) {
    console.error("Dashboard stats error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Unable to load dashboard statistics",
      },
      { status: 500 }
    );
  }
}
