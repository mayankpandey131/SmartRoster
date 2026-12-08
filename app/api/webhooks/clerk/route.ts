
import { NextRequest, NextResponse } from "next/server";
import { verifyWebhook } from "@clerk/nextjs/webhooks";
import { clerkClient } from "@clerk/nextjs/server";

import { prisma } from "@/lib/prisma";

export async function POST(request: NextRequest) {
  // 1. Verify that the request genuinely came from Clerk
  let event;

  try {
    event = await verifyWebhook(request);
  } catch (error) {
    console.error("Clerk webhook verification failed:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Invalid webhook signature.",
      },
      { status: 400 }
    );
  }

  try {
    // 2. Process only user creation and update events
    if (
      event.type !== "user.created" &&
      event.type !== "user.updated"
    ) {
      return NextResponse.json({
        received: true,
        processed: false,
        message: "Event does not require processing.",
      });
    }

    const clerkUser = event.data;

    // 3. Read SmartRoster employee information from Clerk metadata
    const metadata = clerkUser.public_metadata as {
      employeeId?: string;
      role?: string;
    };

    const employeeId = metadata?.employeeId;

    // Ignore accounts not created through SmartRoster invitations
    if (!employeeId) {
      return NextResponse.json({
        received: true,
        linked: false,
        message: "No SmartRoster employee ID found.",
      });
    }

    // 4. Find the primary email address
    const primaryEmail = clerkUser.email_addresses.find(
      (email) =>
        email.id === clerkUser.primary_email_address_id
    );

    // Do not link an account until the primary email is verified
    if (
      !primaryEmail ||
      primaryEmail.verification?.status !== "verified"
    ) {
      return NextResponse.json({
        received: true,
        linked: false,
        message: "Primary email is not verified yet.",
      });
    }

    const normalizedEmail = primaryEmail.email_address
      .trim()
      .toLowerCase();

    // 5. Find the employee in PostgreSQL
    const employee = await prisma.employee.findUnique({
      where: {
        id: employeeId,
      },
      include: {
        leadingPod: true,
      },
    });

    if (!employee) {
      console.error(
        "SmartRoster employee not found:",
        employeeId
      );

      return NextResponse.json({
        received: true,
        linked: false,
        message: "Employee record not found.",
      });
    }

    // 6. Verify that the invitation email matches the employee email
    if (
      employee.email.trim().toLowerCase() !== normalizedEmail
    ) {
      console.error(
        "Employee email mismatch:",
        employeeId
      );

      return NextResponse.json({
        received: true,
        linked: false,
        message: "Employee email does not match.",
      });
    }

    // 7. Do not allow inactive employees to link accounts
    if (employee.status !== "ACTIVE") {
      return NextResponse.json({
        received: true,
        linked: false,
        message: "Employee is inactive.",
      });
    }

    // 8. Prevent another Clerk account from linking to this employee
    if (
      employee.clerkUserId &&
      employee.clerkUserId !== clerkUser.id
    ) {
      console.error(
        "Employee already linked to another Clerk account:",
        employeeId
      );

      return NextResponse.json({
        received: true,
        linked: false,
        message: "Employee is already linked to another account.",
      });
    }

    // 9. Determine role from the current database relationship
    const role = employee.leadingPod
      ? "pod_lead"
      : "employee";

    // 10. Update trusted Clerk metadata
    const client = await clerkClient();

    await client.users.updateUserMetadata(clerkUser.id, {
      publicMetadata: {
        employeeId: employee.id,
        role,
      },
    });

    // 11. Link the Clerk account and update invitation status
    await prisma.employee.update({
      where: {
        id: employee.id,
      },
      data: {
        clerkUserId: clerkUser.id,
        invitationStatus: "LINKED",
        invitationAcceptedAt:
          employee.invitationAcceptedAt || new Date(),
      },
    });

    console.log(
      `SmartRoster account linked successfully: ${employee.email}`
    );

    return NextResponse.json({
      received: true,
      linked: true,
      message: "Employee account linked successfully.",
      data: {
        employeeId: employee.id,
        clerkUserId: clerkUser.id,
        invitationStatus: "LINKED",
        role,
      },
    });
  } catch (error) {
    console.error("Clerk webhook processing error:", error);

    // Return 500 for processing errors so Clerk can retry delivery
    return NextResponse.json(
      {
        success: false,
        message: "Webhook processing failed. Please retry.",
      },
      { status: 500 }
    );
  }
}
