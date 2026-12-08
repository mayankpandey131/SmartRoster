
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    const podCount = await prisma.pod.count();

    return NextResponse.json({
      success: true,
      message: "PostgreSQL connected successfully!",
      totalPods: podCount,
    });
  } catch (error) {
    console.error("Database error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Database connection failed",
      },
      { status: 500 }
    );
  }
}
