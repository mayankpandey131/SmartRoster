
"use client";

import { useEffect, useState, type FormEvent } from "react";

type UserRole = "admin" | "pod_lead" | "employee";

type RosterConflict = {
  id: string;
  date: string;
  rosterId: string;
  rosterStatus: "DRAFT" | "PUBLISHED";
  month: number;
  year: number;
  brand: {
    id: string;
    name: string;
  };
  process: {
    id: string;
    name: string;
  };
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
  rosterConflicts?: RosterConflict[];
};

type ReplacementEmployee = {
  id: string;
  fullName: string;
  employeeCode: string;
  email: string;
};

type ReassignAssignment = {
  id: string;
  date: string;
  rosterId: string;
  rosterStatus: "DRAFT" | "PUBLISHED";
  currentEmployee: {
    id: string;
    fullName: string;
    employeeCode: string;
  };
  brand: {
    id: string;
    name: string;
  };
  process: {
    id: string;
    name: string;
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
  const [role, setRole] = useState<UserRole | null>(null);
  const [isRoleLoading, setIsRoleLoading] = useState(true);

  const isAdmin = role === "admin";
  const isPodLead = role === "pod_lead";
  const isEmployee = role === "employee";

  const canReview = isAdmin;
  const canDelete = isAdmin;
  const canApplyLeave = isEmployee || isPodLead;

  const [leaves, setLeaves] = useState<Leave[]>([]);

  const [leaveType, setLeaveType] = useState("PLANNED");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [reason, setReason] = useState("");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [actionId, setActionId] = useState<string | null>(null);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // Reassignment modal state
  const [selectedConflict, setSelectedConflict] =
    useState<RosterConflict | null>(null);

  const [reassignAssignment, setReassignAssignment] =
    useState<ReassignAssignment | null>(null);

  const [replacementEmployees, setReplacementEmployees] =
    useState<ReplacementEmployee[]>([]);

  const [selectedEmployeeId, setSelectedEmployeeId] = useState("");
  const [reassignReason, setReassignReason] = useState("");
  const [loadingReplacements, setLoadingReplacements] = useState(false);
  const [reassigning, setReassigning] = useState(false);

  // Fetch logged-in user's role.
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
        } else if (isMounted) {
          throw new Error("Invalid user role");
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

    void fetchRole();

    return () => {
      isMounted = false;
    };
  }, []);

  // Fetch leave requests and their roster conflicts.
  async function loadData() {
    try {
      setLoading(true);

      const response = await fetch("/api/leaves", {
        cache: "no-store",
      });

      const result = await readApiResponse(response);

      if (!response.ok || !result.success) {
        throw new Error(
          result.message || "Unable to fetch leave requests"
        );
      }

      setLeaves(result.data);
      setError("");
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

  // Load data after role is identified.
  useEffect(() => {
    if (!role) return;

    // Defer the state updates until after the effect has completed.
    const task = Promise.resolve().then(() => loadData());

    return () => {
      void task;
    };
    
  }, [role]);

  // Submit leave request.
  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    setError("");
    setSuccess("");

    if (!startDate || !endDate) {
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

  // Approve or reject leave request.
  async function handleReview(
    id: string,
    status: "APPROVED" | "REJECTED"
  ) {
    if (!isAdmin) {
      setError("Only Admin can approve or reject leave requests.");
      return;
    }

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

  // Delete leave request.
  async function handleDelete(id: string) {
    if (!isAdmin) {
      setError("Only Admin can delete leave requests.");
      return;
    }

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

  // Open reassignment modal and fetch eligible employees.
  async function openReassignModal(conflict: RosterConflict) {
    if (!isAdmin) return;

    if (conflict.rosterStatus !== "PUBLISHED") {
      setError(
        "This reassignment option is currently available only for published rosters."
      );
      return;
    }

    setSelectedConflict(conflict);
    setReassignAssignment(null);
    setReplacementEmployees([]);
    setSelectedEmployeeId("");
    setReassignReason("");
    setError("");
    setSuccess("");

    try {
      setLoadingReplacements(true);

      const response = await fetch(
        `/api/rosters/reassign?assignmentId=${encodeURIComponent(conflict.id)}`,
        {
          cache: "no-store",
        }
      );

      const result = await readApiResponse(response);

      if (!response.ok || !result.success) {
        throw new Error(
          result.message || "Unable to fetch replacement employees"
        );
      }

      setReassignAssignment(result.data.assignment);
      setReplacementEmployees(result.data.availableEmployees || []);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load replacement employees"
      );
    } finally {
      setLoadingReplacements(false);
    }
  }

  // Close reassignment modal.
  function closeReassignModal() {
    if (reassigning) return;

    setSelectedConflict(null);
    setReassignAssignment(null);
    setReplacementEmployees([]);
    setSelectedEmployeeId("");
    setReassignReason("");
  }

  // Submit reassignment.
  async function handleReassign(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (!isAdmin || !selectedConflict || !selectedEmployeeId) {
      setError("Please select a replacement employee.");
      return;
    }

    try {
      setReassigning(true);
      setError("");
      setSuccess("");

      const response = await fetch("/api/rosters/reassign", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          assignmentId: selectedConflict.id,
          employeeId: selectedEmployeeId,
          reason: reassignReason,
        }),
      });

      const result = await readApiResponse(response);

      if (!response.ok || !result.success) {
        throw new Error(
          result.message || "Unable to reassign employee"
        );
      }

      setSuccess(
        result.message || "Roster assignment reassigned successfully."
      );

      closeReassignModal();
      await loadData();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong"
      );
    } finally {
      setReassigning(false);
    }
  }

  // Statistics.
  const pendingCount = leaves.filter(
    (leave) => leave.status === "PENDING"
  ).length;

  const approvedCount = leaves.filter(
    (leave) => leave.status === "APPROVED"
  ).length;

  const rejectedCount = leaves.filter(
    (leave) => leave.status === "REJECTED"
  ).length;

  const conflictCount = leaves.reduce(
    (total, leave) =>
      total + (leave.rosterConflicts?.length || 0),
    0
  );

  function statusClass(status: Leave["status"]) {
    if (status === "APPROVED") {
      return "bg-green-100 text-green-700";
    }

    if (status === "REJECTED") {
      return "bg-red-100 text-red-700";
    }

    return "bg-yellow-100 text-yellow-700";
  }

  // Loading screen.
  if (isRoleLoading) {
    return (
      <main className="min-h-screen bg-slate-100 p-10">
        <p className="text-lg text-slate-600">
          Loading user information...
        </p>
      </main>
    );
  }

  // Access denied.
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
                ? "View your pod's leave requests and apply for your own leave."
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
        <div className="mb-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-5">

          <div className="rounded-xl border bg-white p-6 shadow-sm">
            <p className="text-sm text-slate-500">Total Requests</p>
            <h2 className="mt-2 text-3xl font-bold">
              {leaves.length}
            </h2>
          </div>

          <div className="rounded-xl border bg-white p-6 shadow-sm">
            <p className="text-sm text-slate-500">Pending</p>
            <h2 className="mt-2 text-3xl font-bold text-yellow-600">
              {pendingCount}
            </h2>
          </div>

          <div className="rounded-xl border bg-white p-6 shadow-sm">
            <p className="text-sm text-slate-500">Approved</p>
            <h2 className="mt-2 text-3xl font-bold text-green-600">
              {approvedCount}
            </h2>
          </div>

          <div className="rounded-xl border bg-white p-6 shadow-sm">
            <p className="text-sm text-slate-500">Rejected</p>
            <h2 className="mt-2 text-3xl font-bold text-red-600">
              {rejectedCount}
            </h2>
          </div>

          <div className="rounded-xl border bg-white p-6 shadow-sm">
            <p className="text-sm text-slate-500">Roster Conflicts</p>
            <h2 className="mt-2 text-3xl font-bold text-orange-600">
              {conflictCount}
            </h2>
          </div>

        </div>

        {/* Apply Leave Form */}
        {canApplyLeave && (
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

                  <input
                    type="text"
                    value="Your own account"
                    disabled
                    className="w-full rounded-lg border border-slate-300 bg-slate-100 px-4 py-3"
                  />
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
                disabled={saving}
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
                Leave Requests
              </h2>

              <p className="mt-1 text-sm text-slate-500">
                {leaves.length} requests registered
              </p>
            </div>

            <button
              onClick={() => void loadData()}
              disabled={loading}
              className="rounded-lg border px-4 py-2 text-sm font-medium hover:bg-slate-50 disabled:opacity-50"
            >
              {loading ? "Refreshing..." : "Refresh"}
            </button>

          </div>

          {loading ? (
            <p className="p-6 text-slate-500">
              Loading leave requests...
            </p>
          ) : leaves.length === 0 ? (
            <p className="p-6 text-slate-500">
              No leave requests found.
              {canApplyLeave && " You can create your first request above."}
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
                  {leaves.map((leave) => {
                    const conflicts = leave.rosterConflicts || [];

                    return (
                      <tr key={leave.id} className="border-t align-top">

                        <td className="p-4">
                          <p className="font-semibold text-slate-900">
                            {leave.employee.fullName}
                          </p>

                          <p className="text-sm text-slate-500">
                            {leave.employee.employeeCode}
                          </p>

                          {leave.employee.pod?.name && (
                            <p className="mt-1 text-xs text-slate-400">
                              {leave.employee.pod.name}
                            </p>
                          )}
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

                            {/* Admin review actions */}
                            {canReview && leave.status === "PENDING" && (
                              <>
                                <button
                                  onClick={() =>
                                    void handleReview(leave.id, "APPROVED")
                                  }
                                  disabled={actionId === leave.id}
                                  className="rounded-md bg-green-50 px-3 py-2 text-sm text-green-700 hover:bg-green-100 disabled:opacity-50"
                                >
                                  Approve
                                </button>

                                <button
                                  onClick={() =>
                                    void handleReview(leave.id, "REJECTED")
                                  }
                                  disabled={actionId === leave.id}
                                  className="rounded-md bg-yellow-50 px-3 py-2 text-sm text-yellow-700 hover:bg-yellow-100 disabled:opacity-50"
                                >
                                  Reject
                                </button>
                              </>
                            )}

                            {/* Admin delete action */}
                            {canDelete && (
                              <button
                                onClick={() => void handleDelete(leave.id)}
                                disabled={actionId === leave.id}
                                className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700 hover:bg-red-100 disabled:opacity-50"
                              >
                                Delete
                              </button>
                            )}

                            {!canReview && !canDelete && (
                              <span className="text-sm text-slate-400">
                                View only
                              </span>
                            )}

                          </div>
                        </td>

                        {/* Roster conflicts */}
                        {conflicts.length > 0 && (
                          <td colSpan={7} className="border-t bg-orange-50/60 p-4">
                            <div className="rounded-lg border border-orange-200 bg-white p-4">

                              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                                <div>
                                  <h3 className="font-semibold text-orange-800">
                                    Roster Conflicts ({conflicts.length})
                                  </h3>

                                  <p className="mt-1 text-xs text-slate-500">
                                    This employee has existing roster assignments during approved leave.
                                  </p>
                                </div>

                                <span className="rounded-full bg-orange-100 px-3 py-1 text-xs font-semibold text-orange-700">
                                  Action required
                                </span>
                              </div>

                              <div className="space-y-3">
                                {conflicts.map((conflict) => (
                                  <div
                                    key={conflict.id}
                                    className="flex flex-col justify-between gap-3 rounded-lg border p-3 md:flex-row md:items-center"
                                  >
                                    <div className="space-y-1">
                                      <p className="font-semibold text-slate-800">
                                        {formatDate(conflict.date)}
                                      </p>

                                      <p className="text-sm text-slate-600">
                                        {conflict.brand.name} · {conflict.process.name}
                                      </p>

                                      <p className="text-xs text-slate-500">
                                        Roster: {conflict.month}/{conflict.year}
                                      </p>

                                      <span
                                        className={`inline-block rounded-full px-2 py-1 text-xs font-medium ${
                                          conflict.rosterStatus === "PUBLISHED"
                                            ? "bg-green-100 text-green-700"
                                            : "bg-slate-100 text-slate-600"
                                        }`}
                                      >
                                        {conflict.rosterStatus}
                                      </span>
                                    </div>

                                    {isAdmin && conflict.rosterStatus === "PUBLISHED" && (
                                      <button
                                        onClick={() => void openReassignModal(conflict)}
                                        className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
                                      >
                                        Reassign
                                      </button>
                                    )}

                                    {isAdmin && conflict.rosterStatus === "DRAFT" && (
                                      <span className="text-xs text-slate-500">
                                        Use Draft roster editing
                                      </span>
                                    )}
                                  </div>
                                ))}
                              </div>

                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>

              </table>
            </div>
          )}

        </section>

        {/* Reassignment Modal */}
        {selectedConflict && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">

            <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl bg-white p-6 shadow-xl">

              <div className="mb-5 flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-xl font-bold text-slate-900">
                    Reassign Roster Employee
                  </h2>

                  <p className="mt-1 text-sm text-slate-500">
                    Replace the employee for this published assignment.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={closeReassignModal}
                  disabled={reassigning}
                  className="rounded-lg px-3 py-1 text-xl text-slate-500 hover:bg-slate-100 disabled:opacity-50"
                  aria-label="Close modal"
                >
                  ×
                </button>
              </div>

              <div className="mb-5 rounded-lg border bg-slate-50 p-4">
                <p className="text-xs font-medium uppercase text-slate-500">
                  Assignment details
                </p>

                <p className="mt-2 font-semibold text-slate-900">
                  {reassignAssignment?.brand.name || "Loading..."}
                  {" · "}
                  {reassignAssignment?.process.name || ""}
                </p>

                <p className="mt-1 text-sm text-slate-600">
                  Date: {formatDate(selectedConflict.date)}
                </p>

                <p className="mt-1 text-sm text-slate-600">
                  Current employee: {reassignAssignment?.currentEmployee.fullName || "Loading..."}
                </p>
              </div>

              {loadingReplacements ? (
                <p className="py-6 text-center text-slate-500">
                  Checking eligible employees...
                </p>
              ) : (
                <form onSubmit={handleReassign} className="space-y-5">

                  <div>
                    <label className="mb-2 block text-sm font-medium text-slate-700">
                      Replacement Employee
                    </label>

                    <select
                      value={selectedEmployeeId}
                      onChange={(e) => setSelectedEmployeeId(e.target.value)}
                      required
                      className="w-full rounded-lg border border-slate-300 bg-white px-4 py-3"
                    >
                      <option value="">
                        Select an eligible employee
                      </option>

                      {replacementEmployees.map((employee) => (
                        <option key={employee.id} value={employee.id}>
                          {employee.fullName} ({employee.employeeCode})
                        </option>
                      ))}
                    </select>

                    {replacementEmployees.length === 0 && (
                      <p className="mt-2 text-sm text-red-600">
                        No eligible replacement employees found for this assignment.
                      </p>
                    )}

                    <p className="mt-2 text-xs text-slate-500">
                      Only active employees with matching brand/process eligibility and availability are listed.
                    </p>
                  </div>

                  <div>
                    <label className="mb-2 block text-sm font-medium text-slate-700">
                      Reassignment Reason
                    </label>

                    <textarea
                      value={reassignReason}
                      onChange={(e) => setReassignReason(e.target.value)}
                      rows={3}
                      maxLength={500}
                      placeholder="Example: Reassigned due to approved leave."
                      className="w-full rounded-lg border border-slate-300 px-4 py-3"
                    />
                  </div>

                  <div className="flex flex-wrap justify-end gap-3">
                    <button
                      type="button"
                      onClick={closeReassignModal}
                      disabled={reassigning}
                      className="rounded-lg border px-4 py-2 text-sm font-medium hover:bg-slate-50 disabled:opacity-50"
                    >
                      Cancel
                    </button>

                    <button
                      type="submit"
                      disabled={
                        reassigning ||
                        !selectedEmployeeId ||
                        replacementEmployees.length === 0
                      }
                      className="rounded-lg bg-blue-600 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {reassigning ? "Reassigning..." : "Confirm Reassignment"}
                    </button>
                  </div>

                </form>
              )}

            </div>
          </div>
        )}

      </div>
    </main>
  );
}
