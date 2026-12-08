
"use client";

import { useEffect, useState } from "react";

type Pod = {
  id: string;
  name: string;
};

type InvitationStatus =
  | "NOT_INVITED"
  | "PENDING"
  | "ACCEPTED"
  | "LINKED"
  | "FAILED";

type Employee = {
  id: string;
  employeeCode: string;
  fullName: string;
  email: string;
  phone: string | null;
  status: "ACTIVE" | "INACTIVE";
  podId: string | null;
  pod: Pod | null;
  clerkUserId: string | null;
  invitationStatus: InvitationStatus;
  clerkInvitationId: string | null;
  invitedAt: string | null;
  invitationAcceptedAt: string | null;
};

type EmployeeForm = {
  employeeCode: string;
  fullName: string;
  email: string;
  phone: string;
  podId: string;
  status: "ACTIVE" | "INACTIVE";
  clerkUserId: string;
};

const emptyForm: EmployeeForm = {
  employeeCode: "",
  fullName: "",
  email: "",
  phone: "",
  podId: "",
  status: "ACTIVE",
  clerkUserId: "",
};

export default function EmployeesPage() {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [pods, setPods] = useState<Pod[]>([]);
  const [form, setForm] = useState<EmployeeForm>(emptyForm);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState<"success" | "error">(
    "success"
  );

  const [sendingInvitationId, setSendingInvitationId] = useState<
    string | null
  >(null);

  async function loadData() {
    try {
      setLoading(true);

      const [employeeResponse, podResponse] = await Promise.all([
        fetch("/api/employees"),
        fetch("/api/pods"),
      ]);

      const employeeResult = await employeeResponse.json();
      const podResult = await podResponse.json();

      if (!employeeResponse.ok || !employeeResult.success) {
        throw new Error(
          employeeResult.message || "Could not load employees"
        );
      }

      if (!podResponse.ok || !podResult.success) {
        throw new Error(
          podResult.message || "Could not load pods"
        );
      }

      setEmployees(employeeResult.data);
      setPods(podResult.data);
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Something went wrong"
      );
      setMessageType("error");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, []);

  function handleInputChange(
    event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>
  ) {
    const { name, value } = event.target;

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  }

  function openAddForm() {
    setEditingId(null);
    setForm(emptyForm);
    setMessage("");
    setShowForm(true);
  }

  function openEditForm(employee: Employee) {
    setEditingId(employee.id);

    setForm({
      employeeCode: employee.employeeCode,
      fullName: employee.fullName,
      email: employee.email,
      phone: employee.phone || "",
      podId: employee.podId || "",
      status: employee.status,
      clerkUserId: employee.clerkUserId || "",
    });

    setMessage("");
    setShowForm(true);
  }

  async function handleSubmit(
    event: React.FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    setSaving(true);
    setMessage("");

    try {
      const isEditing = editingId !== null;

      const url = isEditing
        ? `/api/employees/${editingId}`
        : "/api/employees";

      const method = isEditing ? "PATCH" : "POST";

      const payload = {
        ...form,
        podId: form.podId || null,
        phone: form.phone.trim() || null,
        clerkUserId: form.clerkUserId.trim() || null,
      };

      const response = await fetch(url, {
        method,
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.message || "Unable to save employee"
        );
      }

      setMessage(
        isEditing
          ? "Employee updated successfully!"
          : "Employee created successfully!"
      );

      setMessageType("success");

      setShowForm(false);
      setEditingId(null);
      setForm(emptyForm);

      await loadData();
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Something went wrong"
      );
      setMessageType("error");
    } finally {
      setSaving(false);
    }
  }

  // Send or retry Clerk invitation
  async function sendInvitation(employee: Employee) {
    const confirmed = window.confirm(
      `Send a Clerk login invitation to ${employee.fullName} (${employee.email})?`
    );

    if (!confirmed) return;

    try {
      setSendingInvitationId(employee.id);
      setMessage("");

      const response = await fetch(
        `/api/employees/${employee.id}/invite`,
        {
          method: "POST",
        }
      );

      const result = await response.json();

      // Clerk may already have a pending invitation.
      // Our API syncs that status into PostgreSQL.
      if (response.status === 409 && result.data?.invitationStatus === "PENDING") {
        setMessage(
          result.message ||
            "An invitation is already pending. Ask the employee to check their email."
        );
        setMessageType("success");

        await loadData();
        return;
      }

      if (!response.ok || !result.success) {
        throw new Error(
          result.message || "Unable to send invitation"
        );
      }

      setMessage(
        result.message || `Invitation sent to ${employee.email}`
      );

      setMessageType("success");

      await loadData();
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Unable to send invitation"
      );

      setMessageType("error");
    } finally {
      setSendingInvitationId(null);
    }
  }

  async function deleteEmployee(id: string) {
    const confirmed = window.confirm(
      "Are you sure you want to delete this employee?"
    );

    if (!confirmed) return;

    try {
      const response = await fetch(`/api/employees/${id}`, {
        method: "DELETE",
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.message || "Unable to delete employee"
        );
      }

      setMessage("Employee deleted successfully!");
      setMessageType("success");

      await loadData();
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Something went wrong"
      );

      setMessageType("error");
    }
  }

  function getInvitationStatus(employee: Employee): InvitationStatus {
    // A linked Clerk account always takes priority.
    if (employee.clerkUserId) return "LINKED";

    return employee.invitationStatus || "NOT_INVITED";
  }

  function getStatusBadge(status: InvitationStatus) {
    switch (status) {
      case "LINKED":
        return (
          <span className="rounded-full bg-green-100 px-3 py-1 text-xs font-semibold text-green-700">
            Account Linked
          </span>
        );

      case "ACCEPTED":
        return (
          <span className="rounded-full bg-purple-100 px-3 py-1 text-xs font-semibold text-purple-700">
            Accepted
          </span>
        );

      case "PENDING":
        return (
          <span className="rounded-full bg-blue-100 px-3 py-1 text-xs font-semibold text-blue-700">
            Invitation Pending
          </span>
        );

      case "FAILED":
        return (
          <span className="rounded-full bg-red-100 px-3 py-1 text-xs font-semibold text-red-700">
            Invitation Failed
          </span>
        );

      default:
        return (
          <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
            Not Invited
          </span>
        );
    }
  }

  const linkedCount = employees.filter(
    (employee) => getInvitationStatus(employee) === "LINKED"
  ).length;

  const pendingCount = employees.filter(
    (employee) => getInvitationStatus(employee) === "PENDING"
  ).length;

  const failedCount = employees.filter(
    (employee) => getInvitationStatus(employee) === "FAILED"
  ).length;

  return (
    <main className="min-h-screen bg-slate-100 p-6 text-slate-900">
      <div className="mx-auto max-w-7xl">

        {/* Page Header */}
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-blue-600">
              SMART ROSTER MANAGEMENT
            </p>

            <h1 className="mt-2 text-3xl font-bold">
              Employee Management
            </h1>

            <p className="mt-2 text-slate-500">
              Manage your workforce and team assignments.
            </p>
          </div>

          <button
            onClick={openAddForm}
            className="rounded-lg bg-blue-600 px-5 py-3 font-semibold text-white hover:bg-blue-700"
          >
            + Add Employee
          </button>
        </div>

        {/* Messages */}
        {message && (
          <div
            className={`mb-5 rounded-lg p-4 text-sm ${
              messageType === "success"
                ? "bg-green-50 text-green-800"
                : "bg-red-50 text-red-800"
            }`}
          >
            {message}
          </div>
        )}

        {/* Statistics */}
        <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <div className="rounded-xl bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">
              Total Employees
            </p>
            <p className="mt-2 text-3xl font-bold">
              {employees.length}
            </p>
          </div>

          <div className="rounded-xl bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">
              Active Employees
            </p>
            <p className="mt-2 text-3xl font-bold text-green-600">
              {employees.filter((e) => e.status === "ACTIVE").length}
            </p>
          </div>

          <div className="rounded-xl bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">
              Accounts Linked
            </p>
            <p className="mt-2 text-3xl font-bold text-green-600">
              {linkedCount}
            </p>
          </div>

          <div className="rounded-xl bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">
              Invitations Pending
            </p>
            <p className="mt-2 text-3xl font-bold text-blue-600">
              {pendingCount}
            </p>
          </div>

          <div className="rounded-xl bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">
              Failed Invitations
            </p>
            <p className="mt-2 text-3xl font-bold text-red-600">
              {failedCount}
            </p>
          </div>
        </div>

        {/* Add / Edit Employee Form */}
        {showForm && (
          <section className="mb-6 rounded-xl bg-white p-6 shadow-sm">
            <h2 className="mb-5 text-xl font-bold">
              {editingId ? "Edit Employee" : "Add New Employee"}
            </h2>

            <form onSubmit={handleSubmit}>
              <div className="grid gap-5 sm:grid-cols-2">

                <div>
                  <label className="mb-2 block text-sm font-medium">
                    Employee Code
                  </label>
                  <input
                    name="employeeCode"
                    value={form.employeeCode}
                    onChange={handleInputChange}
                    placeholder="EMP001"
                    disabled={!!editingId}
                    required
                    className="w-full rounded-lg border border-slate-300 p-3 disabled:bg-slate-100"
                  />
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium">
                    Full Name
                  </label>
                  <input
                    name="fullName"
                    value={form.fullName}
                    onChange={handleInputChange}
                    placeholder="Enter employee name"
                    required
                    className="w-full rounded-lg border border-slate-300 p-3"
                  />
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium">
                    Email
                  </label>
                  <input
                    name="email"
                    type="email"
                    value={form.email}
                    onChange={handleInputChange}
                    placeholder="employee@example.com"
                    required
                    className="w-full rounded-lg border border-slate-300 p-3"
                  />
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium">
                    Phone
                  </label>
                  <input
                    name="phone"
                    value={form.phone}
                    onChange={handleInputChange}
                    placeholder="Enter phone number"
                    className="w-full rounded-lg border border-slate-300 p-3"
                  />
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium">
                    Assign Pod
                  </label>
                  <select
                    name="podId"
                    value={form.podId}
                    onChange={handleInputChange}
                    className="w-full rounded-lg border border-slate-300 bg-white p-3"
                  >
                    <option value="">No Pod Assigned</option>
                    {pods.map((pod) => (
                      <option key={pod.id} value={pod.id}>
                        {pod.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium">
                    Status
                  </label>
                  <select
                    name="status"
                    value={form.status}
                    onChange={handleInputChange}
                    className="w-full rounded-lg border border-slate-300 bg-white p-3"
                  >
                    <option value="ACTIVE">Active</option>
                    <option value="INACTIVE">Inactive</option>
                  </select>
                </div>

                {editingId && (
                  <div className="sm:col-span-2">
                    <label className="mb-2 block text-sm font-medium">
                      Clerk User ID
                    </label>
                    <input
                      name="clerkUserId"
                      value={form.clerkUserId}
                      onChange={handleInputChange}
                      placeholder="Enter Clerk User ID"
                      className="w-full rounded-lg border border-slate-300 p-3"
                    />
                    <p className="mt-1 text-xs text-slate-500">
                      Link an existing Clerk account to this employee. Leave blank to unlink the account.
                    </p>
                  </div>
                )}

              </div>

              <div className="mt-6 flex gap-3">
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-blue-600 px-5 py-3 font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {saving
                    ? "Saving..."
                    : editingId
                    ? "Update Employee"
                    : "Save Employee"}
                </button>

                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="rounded-lg border border-slate-300 px-5 py-3 font-semibold"
                >
                  Cancel
                </button>
              </div>
            </form>
          </section>
        )}

        {/* Employees Table */}
        <section className="overflow-hidden rounded-xl bg-white shadow-sm">
          <div className="border-b p-5">
            <h2 className="text-lg font-bold">
              All Employees
            </h2>

            <p className="mt-1 text-sm text-slate-500">
              Employee and account information from PostgreSQL.
            </p>
          </div>

          {loading ? (
            <p className="p-8 text-center text-slate-500">
              Loading employees...
            </p>
          ) : employees.length === 0 ? (
            <div className="p-10 text-center">
              <p className="text-lg font-semibold">
                No employees found
              </p>
              <p className="mt-2 text-sm text-slate-500">
                Click Add Employee to create your first employee.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th className="p-4">Employee</th>
                    <th className="p-4">Code</th>
                    <th className="p-4">Pod</th>
                    <th className="p-4">Status</th>
                    <th className="p-4">Account</th>
                    <th className="p-4">Actions</th>
                  </tr>
                </thead>

                <tbody>
                  {employees.map((employee) => {
                    const invitationStatus =
                      getInvitationStatus(employee);

                    const isLinked = invitationStatus === "LINKED";
                    const isPending = invitationStatus === "PENDING";
                    const isFailed = invitationStatus === "FAILED";

                    const canInvite =
                      employee.status === "ACTIVE" &&
                      !isLinked &&
                      !isPending &&
                      (invitationStatus === "NOT_INVITED" || isFailed);

                    return (
                      <tr
                        key={employee.id}
                        className="border-t border-slate-100"
                      >
                        <td className="p-4">
                          <p className="font-semibold">
                            {employee.fullName}
                          </p>
                          <p className="text-slate-500">
                            {employee.email}
                          </p>
                        </td>

                        <td className="p-4">
                          {employee.employeeCode}
                        </td>

                        <td className="p-4">
                          {employee.pod?.name || "Not Assigned"}
                        </td>

                        <td className="p-4">
                          <span
                            className={`rounded-full px-3 py-1 text-xs font-semibold ${
                              employee.status === "ACTIVE"
                                ? "bg-green-100 text-green-700"
                                : "bg-slate-100 text-slate-600"
                            }`}
                          >
                            {employee.status}
                          </span>
                        </td>

                        <td className="p-4">
                          {getStatusBadge(invitationStatus)}

                          {employee.invitedAt && (
                            <p className="mt-1 text-xs text-slate-400">
                              Sent:{" "}
                              {new Date(employee.invitedAt).toLocaleDateString()}
                            </p>
                          )}
                        </td>

                        <td className="p-4">
                          <div className="flex flex-wrap gap-2">
                            <button
                              onClick={() => openEditForm(employee)}
                              className="rounded-md bg-blue-50 px-3 py-2 font-medium text-blue-700 hover:bg-blue-100"
                            >
                              Edit
                            </button>

                            {canInvite && (
                              <button
                                onClick={() => sendInvitation(employee)}
                                disabled={
                                  sendingInvitationId === employee.id
                                }
                                className="rounded-md bg-green-50 px-3 py-2 font-medium text-green-700 hover:bg-green-100 disabled:cursor-not-allowed disabled:opacity-50"
                              >
                                {sendingInvitationId === employee.id
                                  ? "Sending..."
                                  : isFailed
                                  ? "Retry Invitation"
                                  : "Send Invitation"}
                              </button>
                            )}

                            {isPending && (
                              <span className="px-2 py-2 text-xs font-medium text-blue-700">
                                Awaiting Acceptance
                              </span>
                            )}

                            {isLinked && (
                              <span className="px-2 py-2 text-xs font-medium text-green-700">
                                Login Active
                              </span>
                            )}

                            <button
                              onClick={() => deleteEmployee(employee.id)}
                              className="rounded-md bg-red-50 px-3 py-2 font-medium text-red-700 hover:bg-red-100"
                            >
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

      </div>
    </main>
  );
}
