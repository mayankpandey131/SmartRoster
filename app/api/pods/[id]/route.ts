
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

type RouteContext = {
  params: Promise<{ id: string }>;
};

// UPDATE POD
export async function PATCH(
  request: Request,
  { params }: RouteContext
) {
  try {
    const { id } = await params;
    const body = await request.json();

    const name = body.name?.trim();
    const description = body.description?.trim() || null;

    if (!name) {
      return NextResponse.json(
        { success: false, message: "Pod name is required" },
        { status: 400 }
      );
    }

    const pod = await prisma.pod.update({
      where: { id },
      data: { name, description },
    });

    return NextResponse.json({
      success: true,
      message: "Pod updated successfully",
      data: pod,
    });
  } catch (error) {
    console.error("Update pod error:", error);

    return NextResponse.json(
      { success: false, message: "Failed to update pod" },
      { status: 500 }
    );
  }
}

// DELETE POD
export async function DELETE(
  request: Request,
  { params }: RouteContext
) {
  try {
    const { id } = await params;

    await prisma.pod.delete({
      where: { id },
    });

    return NextResponse.json({
      success: true,
      message: "Pod deleted successfully",
    });
  } catch (error) {
    console.error("Delete pod error:", error);

    return NextResponse.json(
      { success: false, message: "Failed to delete pod" },
      { status: 500 }
    );
  }
}
