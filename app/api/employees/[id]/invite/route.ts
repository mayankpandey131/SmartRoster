
import { NextResponse } from "next/server";
import { clerkClient } from "@clerk/nextjs/server";

import { prisma } from "@/lib/prisma";
import { getCurrentUserContext } from "@/lib/authorization";

type ClerkInvitationError = {
  errors?: {
    code?: string;
    message?: string;
  }[];
};

function isDuplicateInvitation(error: unknown): boolean {
  if (!error || typeof error !== "object") {
    return false;
  }

  const clerkError = error as ClerkInvitationError;

  return (
    clerkError.errors?.some(
      (item) =>
        item.code === "duplicate_record" ||
        item.code === "duplicate_invitation"
    ) ?? false
  );
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  let employeeId: string | undefined;
  let invitationCreated = false;

  try {
    // 1. Only Admin can send invitations
    const user = await getCurrentUserContext();

    if (!user || user.role !== "ADMIN") {
      return NextResponse.json(
        {
          success: false,
          message: "Admin access required.",
        },
        { status: 403 }
      );
    }

    // 2. Get employee ID
    const { id } = await params;
    employeeId = id;

    // 3. Find employee in PostgreSQL
    const employee = await prisma.employee.findUnique({
      where: { id },
      include: {
        leadingPod: true,
      },
    });

    if (!employee) {
      return NextResponse.json(
        {
          success: false,
          message: "Employee not found.",
        },
        { status: 404 }
      );
    }

    // 4. Check employee status
    if (employee.status !== "ACTIVE") {
      return NextResponse.json(
        {
          success: false,
          message: "Inactive employees cannot be invited.",
        },
        { status: 400 }
      );
    }

    // 5. Check whether account is already linked
    if (employee.clerkUserId) {
      return NextResponse.json(
        {
          success: false,
          message: "Employee account is already linked.",
        },
        { status: 409 }
      );
    }

    // 6. Check database invitation status
    if (employee.invitationStatus === "PENDING") {
      return NextResponse.json(
        {
          success: false,
          message:
            "An invitation is already pending. Ask the employee to check their email.",
          data: {
            invitationStatus: "PENDING",
            invitationId: employee.clerkInvitationId,
          },
        },
        { status: 409 }
      );
    }

    // 7. Determine role from current Pod Lead assignment
    const role = employee.leadingPod ? "pod_lead" : "employee";

    // 8. Create Clerk invitation
    const client = await clerkClient();

    let invitation;

    try {
      invitation = await client.invitations.createInvitation({
        emailAddress: employee.email,
        publicMetadata: {
          employeeId: employee.id,
          role,
        },
      });

      invitationCreated = true;
    } catch (error) {
      // 9. Handle invitation already pending in Clerk
      if (isDuplicateInvitation(error)) {
        await prisma.employee.update({
          where: { id: employee.id },
          data: {
            invitationStatus: "PENDING",
            invitedAt: employee.invitedAt || new Date(),
          },
        });

        return NextResponse.json(
          {
            success: false,
            message:
              "Clerk already has a pending invitation for this email. The employee should check their inbox or spam folder.",
            data: {
              invitationStatus: "PENDING",
              invitationId: employee.clerkInvitationId,
            },
          },
          { status: 409 }
        );
      }

      throw error;
    }

    // 10. Save successful invitation in PostgreSQL
    await prisma.employee.update({
      where: { id: employee.id },
      data: {
        invitationStatus: "PENDING",
        clerkInvitationId: invitation.id,
        invitedAt: new Date(),
        invitationAcceptedAt: null,
      },
    });

   return NextResponse.json({
  success: true,
  message:
    "An invitation is already pending for this employee. Please ask them to check their inbox or spam folder.",
  data: {
    invitationStatus: "PENDING",
    invitationId: employee.clerkInvitationId,
  },
});
  } catch (error) {
    console.error("Employee invitation error:", error);

    // Mark as FAILED only when Clerk did not create the invitation.
    // If Clerk created it but the database update failed,
    // do not incorrectly mark it as FAILED.
    if (employeeId && !invitationCreated) {
      try {
        await prisma.employee.updateMany({
          where: {
            id: employeeId,
            clerkUserId: null,
          },
          data: {
            invitationStatus: "FAILED",
          },
        });
      } catch (dbError) {
        console.error(
          "Could not update invitation status:",
          dbError
        );
      }
    }

    return NextResponse.json(
      {
        success: false,
        message:
          error instanceof Error
            ? error.message
            : "Unable to send employee invitation.",
      },
      { status: 500 }
    );
  }
}
