
import { NextResponse } from "next/server";
import { getCurrentUserRole } from "@/lib/authorization";

export async function GET() {
  try {
    const user = await getCurrentUserRole();

    if (!user) {
      return NextResponse.json(
        {
          success: false,
          message: "Unauthorized",
        },
        { status: 401 }
      );
    }

    return NextResponse.json({
      success: true,
      role:
        user.role === "ADMIN"
          ? "admin"
          : user.role === "POD_LEAD"
            ? "pod_lead"
            : "employee",
    });
  } catch (error) {
    console.error("Fetch current role error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to fetch role",
      },
      { status: 500 }
    );
  }
}
