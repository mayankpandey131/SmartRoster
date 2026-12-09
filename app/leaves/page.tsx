
"use client";

import { useEffect, useState } from "react";

type UserRole = "admin" | "pod_lead" | "employee";

type Employee = {
  id: string;
  employeeCode: string;
  fullName: string;
  email: string;
};

type Leave = {
  id: string;
  employeeId: string;
  leaveType: "PLANNED" | "SICK" | "COMP_OFF";
  startDate: string;
  endDate: string;
  reason: string | null;
  status: "PENDING" | "APPROVED" | "REJECTED";
  adminNote: string | null;
  createdAt: string;
  employee: {
    id: string;
    employeeCode: string;
    fullName: string;
    email: string;
    pod?: {
      name: string;
    } | null;
  };
};

async function readApiResponse(response: Response) {
  const text = await response.text();

  if (!text) {
    if (response.ok) return {};
    throw new Error(`Request failed with status ${response.status}`);
  }

  try {
    return JSON.parse(text);
  } catch {
    throw new Error("Server returned an invalid response");
  }
}

function formatDate(date: string) {
  return new Date(date).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

export default function LeavesPage() {
  // Role will now come from our database-based API
  const [role, setRole] = useState<UserRole | null>(null);
  const [isRoleLoading, setIsRoleLoading] = useState(true);

  const isAdmin = role === "admin";
  const isPodLead = role === "pod_lead";
  const isEmployee = role === "employee";

  const canReview = isAdmin || isPodLead;
  const canDelete = isAdmin;

  const [employees, setEmployees] = useState<Employee[]>([]);
  const [leaves, setLeaves] = useState<Leave[]>([]);

  const [employeeId, setEmployeeId] = useState("");
  const [leaveType, setLeaveType] = useState("PLANNED");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [reason, setReason] = useState("");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [actionId, setActionId] = useState<string | null>(null);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // Fetch role from database
  useEffect(() => {
    let isMounted = true;

    async function fetchRole() {
      try {
        const response = await fetch("/api/me/role", {
          method: "GET",
          cache: "no-store",
          credentials: "include",
        });

        const result = await readApiResponse(response);

        if (!response.ok || !result.success) {
          throw new Error(
            result.message || "Unable to fetch user role"
          );
        }

        if (
          isMounted &&
          ["admin", "pod_lead", "employee"].includes(result.role)
        ) {
          setRole(result.role as UserRole);
        }
      } catch (err) {
        console.error("Fetch role error:", err);

        if (isMounted) {
          setRole(null);
          setError(
            err instanceof Error
              ? err.message
              : "Unable to identify user role"
          );
        }
      } finally {
        if (isMounted) {
          setIsRoleLoading(false);
        }
      }
    }

    fetchRole();

    return () => {
      isMounted = false;
    };
  }, []);

  // Fetch employees and leave requests
  async function loadData() {
    try {
      setLoading(true);
      setError("");

      const [employeeResponse, leaveResponse] = await Promise.all([
        fetch("/api/employees", {
          cache: "no-store",
        }),
        fetch("/api/leaves", {
          cache: "no-store",
        }),
      ]);

      const employeeResult = await readApiResponse(employeeResponse);
      const leaveResult = await readApiResponse(leaveResponse);

      if (!employeeResponse.ok || !employeeResult.success) {
        throw new Error(
          employeeResult.message || "Unable to fetch employees"
        );
      }

      if (!leaveResponse.ok || !leaveResult.success) {
        throw new Error(
          leaveResult.message || "Unable to fetch leave requests"
        );
      }

      setEmployees(employeeResult.data);
      setLeaves(leaveResult.data);

      // Employee can apply only for their own leave
      if (
        role === "employee" &&
        employeeResult.data.length > 0
      ) {
        setEmployeeId(employeeResult.data[0].id);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong"
      );
    } finally {
      setLoading(false);
    }
  }

  // Load data after role has been identified
  useEffect(() => {
    if (role) {
      loadData();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [role]);

  // Submit leave request
  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    setError("");
    setSuccess("");

    if (!employeeId || !startDate || !endDate) {
      setError("Please fill all required fields");
      return;
    }

    if (endDate < startDate) {
      setError("End date cannot be before start date");
      return;
    }

    try {
      setSaving(true);

      const response = await fetch("/api/leaves", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          employeeId,
          leaveType,
          startDate,
          endDate,
          reason,
        }),
      });

      const result = await readApiResponse(response);

      if (!response.ok || result.success === false) {
        throw new Error(
          result.message || "Unable to create leave request"
        );
      }

      setEmployeeId(isEmployee ? employeeId : "");
      setLeaveType("PLANNED");
      setStartDate("");
      setEndDate("");
      setReason("");

      setSuccess("Leave request created successfully!");

      await loadData();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong"
      );
    } finally {
      setSaving(false);
    }
  }

  // Approve or reject leave request
  async function handleReview(
    id: string,
    status: "APPROVED" | "REJECTED"
  ) {
    const adminNote = window.prompt(
      `Optional note for ${status.toLowerCase()}:`
    );

    if (adminNote === null) return;

    try {
      setActionId(id);
      setError("");
      setSuccess("");

      const response = await fetch("/api/leaves", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          id,
          status,
          adminNote,
        }),
      });

      const result = await readApiResponse(response);

      if (!response.ok || result.success === false) {
        throw new Error(
          result.message || "Unable to update leave request"
        );
      }

      setSuccess(
        result.message || "Leave request updated successfully"
      );

      await loadData();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong"
      );
    } finally {
      setActionId(null);
    }
  }

  // Delete leave request
  async function handleDelete(id: string) {
    const confirmed = window.confirm(
      "Are you sure you want to delete this leave request?"
    );

    if (!confirmed) return;

    try {
      setActionId(id);
      setError("");
      setSuccess("");

      const response = await fetch(
        `/api/leaves?id=${encodeURIComponent(id)}`,
        {
          method: "DELETE",
        }
      );

      const result = await readApiResponse(response);

      if (!response.ok || result.success === false) {
        throw new Error(
          result.message || "Unable to delete leave request"
        );
      }

      setSuccess("Leave request deleted successfully");

      await loadData();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong"
      );
    } finally {
      setActionId(null);
    }
  }

  // Statistics
  const pendingCount = leaves.filter(
    (leave) => leave.status === "PENDING"
  ).length;

  const approvedCount = leaves.filter(
    (leave) => leave.status === "APPROVED"
  ).length;

  const rejectedCount = leaves.filter(
    (leave) => leave.status === "REJECTED"
  ).length;

  function statusClass(status: Leave["status"]) {
    if (status === "APPROVED") {
      return "bg-green-100 text-green-700";
    }

    if (status === "REJECTED") {
      return "bg-red-100 text-red-700";
    }

    return "bg-yellow-100 text-yellow-700";
  }

  // Wait until database role is loaded
  if (isRoleLoading) {
    return (
      <main className="min-h-screen bg-slate-100 p-10">
        <p className="text-lg text-slate-600">
          Loading user information...
        </p>
      </main>
    );
  }

  if (!role) {
    return (
      <main className="min-h-screen bg-slate-100 p-10">
        <div className="rounded-xl bg-white p-6 shadow-sm">
          <h1 className="text-xl font-bold text-red-600">
            Access Denied
          </h1>

          <p className="mt-2 text-slate-600">
            Your account does not have a valid role.
            Please contact the administrator.
          </p>

          {error && (
            <p className="mt-3 text-sm text-red-600">
              {error}
            </p>
          )}
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-100 p-6 md:p-10">
      <div className="mx-auto max-w-7xl">

        {/* Page Heading */}
        <div className="mb-8">
          <p className="text-sm font-medium text-blue-600">
            SMART ROSTER MANAGEMENT
          </p>

          <h1 className="mt-2 text-3xl font-bold text-slate-900">
            Leave Management
          </h1>

          <p className="mt-2 text-slate-500">
            {isAdmin
              ? "Manage company-wide employee leave requests and approvals."
              : isPodLead
                ? "Manage leave requests and approvals for your pod."
                : "View your leave requests and apply for leave."}
          </p>
        </div>

        {/* Error Message */}
        {error && (
          <div className="mb-5 rounded-lg bg-red-100 p-4 text-red-700">
            {error}
          </div>
        )}

        {/* Success Message */}
        {success && (
          <div className="mb-5 rounded-lg bg-green-100 p-4 text-green-700">
            {success}
          </div>
        )}

        {/* Statistics */}
        <div className="mb-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">

          <div className="rounded-xl border bg-white p-6 shadow-sm">
            <p className="text-sm text-slate-500">
              Total Requests
            </p>
            <h2 className="mt-2 text-3xl font-bold">
              {leaves.length}
            </h2>
          </div>

          <div className="rounded-xl border bg-white p-6 shadow-sm">
            <p className="text-sm text-slate-500">
              Pending
            </p>
            <h2 className="mt-2 text-3xl font-bold text-yellow-600">
              {pendingCount}
            </h2>
          </div>

          <div className="rounded-xl border bg-white p-6 shadow-sm">
            <p className="text-sm text-slate-500">
              Approved
            </p>
            <h2 className="mt-2 text-3xl font-bold text-green-600">
              {approvedCount}
            </h2>
          </div>

          <div className="rounded-xl border bg-white p-6 shadow-sm">
            <p className="text-sm text-slate-500">
              Rejected
            </p>
            <h2 className="mt-2 text-3xl font-bold text-red-600">
              {rejectedCount}
            </h2>
          </div>

        </div>

        {/* Apply Leave Form - Employee Only */}
        {isEmployee && (
          <section className="mb-8 rounded-xl border bg-white p-6 shadow-sm">

            <h2 className="mb-5 text-xl font-bold text-slate-900">
              Apply for Leave
            </h2>

            <form onSubmit={handleSubmit} className="space-y-5">

              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">

                <div>
                  <label className="mb-2 block text-sm font-medium text-slate-700">
                    Employee
                  </label>

                  <select
                    value={employeeId}
                    className="w-full rounded-lg border border-slate-300 bg-slate-100 px-4 py-3"
                    disabled
                  >
                    {employees.map((employee) => (
                      <option key={employee.id} value={employee.id}>
                        {employee.employeeCode} - {employee.fullName}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium text-slate-700">
                    Leave Type
                  </label>

                  <select
                    value={leaveType}
                    onChange={(e) => setLeaveType(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-4 py-3"
                  >
                    <option value="PLANNED">Planned Leave</option>
                    <option value="SICK">Sick Leave</option>
                    <option value="COMP_OFF">Comp Off</option>
                  </select>
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium text-slate-700">
                    Start Date
                  </label>

                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-4 py-3"
                    required
                  />
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium text-slate-700">
                    End Date
                  </label>

                  <input
                    type="date"
                    value={endDate}
                    min={startDate || undefined}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-4 py-3"
                    required
                  />
                </div>

              </div>

              <div>
                <label className="mb-2 block text-sm font-medium text-slate-700">
                  Reason
                </label>

                <textarea
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Enter reason for leave..."
                  rows={3}
                  className="w-full rounded-lg border border-slate-300 px-4 py-3"
                />
              </div>

              <button
                type="submit"
                disabled={saving || !employeeId}
                className="rounded-lg bg-blue-600 px-6 py-3 font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {saving ? "Submitting..." : "Submit Leave Request"}
              </button>

            </form>
          </section>
        )}

        {/* Leave Requests Table */}
        <section className="overflow-hidden rounded-xl border bg-white shadow-sm">

          <div className="flex flex-wrap items-center justify-between gap-3 border-b p-6">

            <div>
              <h2 className="text-xl font-bold text-slate-900">
                {isEmployee ? "My Leave Requests" : "Leave Requests"}
              </h2>

              <p className="mt-1 text-sm text-slate-500">
                {leaves.length} requests registered
              </p>
            </div>

            <button
              onClick={loadData}
              disabled={loading}
              className="rounded-lg border px-4 py-2 text-sm font-medium hover:bg-slate-50 disabled:opacity-50"
            >
              Refresh
            </button>

          </div>

          {loading ? (
            <p className="p-6 text-slate-500">
              Loading leave requests...
            </p>
          ) : leaves.length === 0 ? (
            <p className="p-6 text-slate-500">
              No leave requests found.
              {isEmployee && " You can create your first request above."}
            </p>
          ) : (

            <div className="overflow-x-auto">
              <table className="w-full text-left">

                <thead className="bg-slate-50 text-sm text-slate-600">
                  <tr>
                    <th className="p-4">Employee</th>
                    <th className="p-4">Leave Type</th>
                    <th className="p-4">Start Date</th>
                    <th className="p-4">End Date</th>
                    <th className="p-4">Status</th>
                    <th className="p-4">Reason / Note</th>
                    <th className="p-4">Actions</th>
                  </tr>
                </thead>

                <tbody>
                  {leaves.map((leave) => (
                    <tr key={leave.id} className="border-t">

                      <td className="p-4">
                        <p className="font-semibold text-slate-900">
                          {leave.employee.fullName}
                        </p>
                        <p className="text-sm text-slate-500">
                          {leave.employee.employeeCode}
                        </p>
                      </td>

                      <td className="p-4 text-slate-700">
                        {leave.leaveType.replace("_", " ")}
                      </td>

                      <td className="p-4 text-slate-600">
                        {formatDate(leave.startDate)}
                      </td>

                      <td className="p-4 text-slate-600">
                        {formatDate(leave.endDate)}
                      </td>

                      <td className="p-4">
                        <span
                          className={`rounded-full px-3 py-1 text-xs font-semibold ${statusClass(leave.status)}`}
                        >
                          {leave.status}
                        </span>
                      </td>

                      <td className="max-w-48 p-4 text-sm text-slate-600">
                        {leave.reason || leave.adminNote || "—"}
                      </td>

                      <td className="p-4">
                        <div className="flex flex-wrap gap-2">

                          {/* Admin and Pod Lead can review */}
                          {canReview && leave.status === "PENDING" && (
                            <>
                              <button
                                onClick={() =>
                                  handleReview(leave.id, "APPROVED")
                                }
                                disabled={actionId === leave.id}
                                className="rounded-md bg-green-50 px-3 py-2 text-sm text-green-700 hover:bg-green-100 disabled:opacity-50"
                              >
                                Approve
                              </button>

                              <button
                                onClick={() =>
                                  handleReview(leave.id, "REJECTED")
                                }
                                disabled={actionId === leave.id}
                                className="rounded-md bg-yellow-50 px-3 py-2 text-sm text-yellow-700 hover:bg-yellow-100 disabled:opacity-50"
                              >
                                Reject
                              </button>
                            </>
                          )}

                          {/* Only Admin can delete */}
                          {canDelete && (
                            <button
                              onClick={() => handleDelete(leave.id)}
                              disabled={actionId === leave.id}
                              className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700 hover:bg-red-100 disabled:opacity-50"
                            >
                              Delete
                            </button>
                          )}

                          {!canReview && !canDelete && (
                            <span className="text-sm text-slate-400">
                              No actions available
                            </span>
                          )}

                        </div>
                      </td>

                    </tr>
                  ))}
                </tbody>

              </table>
            </div>
          )}

        </section>

      </div>
    </main>
  );
}
