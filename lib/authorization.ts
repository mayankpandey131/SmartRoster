
import { auth, currentUser } from "@clerk/nextjs/server";
import { prisma } from "@/lib/prisma";

export type UserRole = "ADMIN" | "POD_LEAD" | "EMPLOYEE";

// Get logged-in user's role
export async function getCurrentUserRole(): Promise<{
  userId: string;
  role: UserRole;
} | null> {
  const { userId } = await auth();

  if (!userId) return null;

  const user = await currentUser();

  if (!user) return null;

  const clerkRole = user.publicMetadata?.role;

  let role: UserRole;

  if (clerkRole === "admin") {
    role = "ADMIN";
  } else if (clerkRole === "pod_lead") {
    role = "POD_LEAD";
  } else if (clerkRole === "employee") {
    role = "EMPLOYEE";
  } else {
    return null;
  }

  return { userId, role };
}

// Get logged-in user's Employee record
export async function getCurrentEmployee() {
  const { userId } = await auth();

  if (!userId) return null;

  const employee = await prisma.employee.findUnique({
    where: {
      clerkUserId: userId,
    },
    include: {
      pod: true,
      leadingPod: true,
    },
  });

  return employee;
}

// Get complete logged-in user context
export async function getCurrentUserContext() {
  const user = await getCurrentUserRole();

  if (!user) return null;

  // Admin does not need an Employee record
  if (user.role === "ADMIN") {
    return {
      ...user,
      employee: null,
      pod: null,
    };
  }

  // Employee and Pod Lead must be linked to an Employee record
  const employee = await prisma.employee.findUnique({
    where: {
      clerkUserId: user.userId,
    },
    include: {
      pod: true,
      leadingPod: true,
    },
  });

  if (!employee || employee.status !== "ACTIVE") {
    return null;
  }

  // Pod Lead must have an assigned Pod
  if (user.role === "POD_LEAD" && !employee.leadingPod) {
    return null;
  }

  return {
    ...user,
    employee,
    pod:
      user.role === "POD_LEAD"
        ? employee.leadingPod
        : employee.pod,
  };
}

// Check whether user has one of the allowed roles
export async function hasRole(
  allowedRoles: UserRole[]
): Promise<boolean> {
  const user = await getCurrentUserRole();

  if (!user) return false;

  return allowedRoles.includes(user.role);
}
