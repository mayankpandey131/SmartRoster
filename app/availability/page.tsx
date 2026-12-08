
"use client";

import { useEffect, useState } from "react";

type Employee = {
  id: string;
  employeeCode: string;
  fullName: string;
  status: string;
};

type Availability = {
  id: string;
  employeeId: string;
  date: string;
  status: "AVAILABLE" | "UNAVAILABLE";
  reason: string | null;
  employee: {
    id: string;
    employeeCode: string;
    fullName: string;
  };
};

export default function AvailabilityPage() {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [availabilities, setAvailabilities] = useState<Availability[]>([]);

  const [employeeId, setEmployeeId] = useState("");
  const [date, setDate] = useState("");
  const [status, setStatus] = useState<"AVAILABLE" | "UNAVAILABLE">(
    "UNAVAILABLE"
  );
  const [reason, setReason] = useState("");

  const [editingId, setEditingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [pageLoading, setPageLoading] = useState(true);

  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function loadData() {
    try {
      setPageLoading(true);
      setError("");

      const [employeeResponse, availabilityResponse] = await Promise.all([
        fetch("/api/employees"),
        fetch("/api/availability"),
      ]);

      if (!employeeResponse.ok || !availabilityResponse.ok) {
        throw new Error("Failed to load data");
      }

      const employeeResult = await employeeResponse.json();
      const availabilityResult = await availabilityResponse.json();

      const employeeList = Array.isArray(employeeResult)
        ? employeeResult
        : employeeResult.data || [];

      setEmployees(
        employeeList.filter(
          (employee: Employee) => employee.status === "ACTIVE"
        )
      );

      setAvailabilities(availabilityResult);
    } catch (err) {
      console.error(err);
      setError("Unable to load employees or availability records.");
    } finally {
      setPageLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, []);

  function resetForm() {
    setEmployeeId("");
    setDate("");
    setStatus("UNAVAILABLE");
    setReason("");
    setEditingId(null);
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    setLoading(true);
    setMessage("");
    setError("");

    try {
      const method = editingId ? "PUT" : "POST";

      const body = editingId
        ? {
            id: editingId,
            date,
            status,
            reason,
          }
        : {
            employeeId,
            date,
            status,
            reason,
          };

      const response = await fetch("/api/availability", {
        method,
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Something went wrong");
      }

      setMessage(result.message);
      resetForm();

      await loadData();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Something went wrong"
      );
    } finally {
      setLoading(false);
    }
  }

  function handleEdit(item: Availability) {
    setEditingId(item.id);
    setEmployeeId(item.employeeId);
    setDate(item.date.slice(0, 10));
    setStatus(item.status);
    setReason(item.reason || "");

    setMessage("");
    setError("");

    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleDelete(id: string) {
    const confirmed = window.confirm(
      "Are you sure you want to delete this availability record?"
    );

    if (!confirmed) return;

    setMessage("");
    setError("");

    try {
      const response = await fetch(
        `/api/availability?id=${encodeURIComponent(id)}`,
        { method: "DELETE" }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Delete failed");
      }

      setMessage(result.message);

      if (editingId === id) {
        resetForm();
      }

      await loadData();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Delete failed"
      );
    }
  }

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="mx-auto max-w-6xl space-y-6">

        {/* Header */}
        <div>
          <h1 className="text-3xl font-bold text-gray-900">
            Employee Availability
          </h1>

          <p className="mt-2 text-gray-600">
            Manage date-wise employee availability and unavailability.
          </p>
        </div>

        {/* Statistics */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-xl border bg-white p-5 shadow-sm">
            <p className="text-sm text-gray-500">
              Total Records
            </p>

            <h2 className="mt-2 text-3xl font-bold text-gray-900">
              {availabilities.length}
            </h2>
          </div>

          <div className="rounded-xl border bg-white p-5 shadow-sm">
            <p className="text-sm text-gray-500">
              Available Records
            </p>

            <h2 className="mt-2 text-3xl font-bold text-green-600">
              {
                availabilities.filter(
                  (item) => item.status === "AVAILABLE"
                ).length
              }
            </h2>
          </div>

          <div className="rounded-xl border bg-white p-5 shadow-sm">
            <p className="text-sm text-gray-500">
              Unavailable Records
            </p>

            <h2 className="mt-2 text-3xl font-bold text-red-600">
              {
                availabilities.filter(
                  (item) => item.status === "UNAVAILABLE"
                ).length
              }
            </h2>
          </div>
        </div>

        {/* Add / Edit Form */}
        <div className="rounded-xl border bg-white p-6 shadow-sm">
          <h2 className="mb-5 text-xl font-semibold text-gray-900">
            {editingId ? "Update Availability" : "Add Employee Availability"}
          </h2>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">

              {/* Employee */}
              <div>
                <label className="mb-2 block text-sm font-medium text-gray-700">
                  Select Employee
                </label>

                <select
                  value={employeeId}
                  onChange={(e) => setEmployeeId(e.target.value)}
                  disabled={!!editingId}
                  required
                  className="w-full rounded-lg border border-gray-300 bg-white px-4 py-3 text-gray-900 outline-none focus:border-blue-500"
                >
                  <option value="">Choose an employee</option>

                  {employees.map((employee) => (
                    <option key={employee.id} value={employee.id}>
                      {employee.employeeCode} - {employee.fullName}
                    </option>
                  ))}
                </select>
              </div>

              {/* Date */}
              <div>
                <label className="mb-2 block text-sm font-medium text-gray-700">
                  Select Date
                </label>

                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  required
                  className="w-full rounded-lg border border-gray-300 px-4 py-3 text-gray-900 outline-none focus:border-blue-500"
                />
              </div>

              {/* Status */}
              <div>
                <label className="mb-2 block text-sm font-medium text-gray-700">
                  Availability Status
                </label>

                <select
                  value={status}
                  onChange={(e) =>
                    setStatus(e.target.value as "AVAILABLE" | "UNAVAILABLE")
                  }
                  required
                  className="w-full rounded-lg border border-gray-300 bg-white px-4 py-3 text-gray-900 outline-none focus:border-blue-500"
                >
                  <option value="AVAILABLE">Available</option>
                  <option value="UNAVAILABLE">Unavailable</option>
                </select>
              </div>

              {/* Reason */}
              <div>
                <label className="mb-2 block text-sm font-medium text-gray-700">
                  Reason
                </label>

                <input
                  type="text"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="e.g. Personal work"
                  className="w-full rounded-lg border border-gray-300 px-4 py-3 text-gray-900 outline-none focus:border-blue-500"
                />
              </div>
            </div>

            {editingId && (
              <p className="text-sm text-gray-500">
                Employee cannot be changed while editing an availability record.
              </p>
            )}

            <div className="flex flex-wrap gap-3">
              <button
                type="submit"
                disabled={loading || (!editingId && !employeeId)}
                className="rounded-lg bg-blue-600 px-6 py-3 font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {loading
                  ? "Please wait..."
                  : editingId
                  ? "Update Availability"
                  : "Add Availability"}
              </button>

              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="rounded-lg border border-gray-300 px-6 py-3 font-medium text-gray-700 hover:bg-gray-100"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>
        </div>

        {/* Messages */}
        {message && (
          <div className="rounded-lg border border-green-200 bg-green-50 p-4 text-green-700">
            {message}
          </div>
        )}

        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-red-700">
            {error}
          </div>
        )}

        {/* Availability Table */}
        <div className="overflow-hidden rounded-xl border bg-white shadow-sm">
          <div className="border-b p-6">
            <h2 className="text-xl font-semibold text-gray-900">
              Employee Availability Records
            </h2>

            <p className="mt-1 text-sm text-gray-500">
              View, edit and delete date-wise availability.
            </p>
          </div>

          {pageLoading ? (
            <p className="p-8 text-center text-gray-500">
              Loading availability records...
            </p>
          ) : availabilities.length === 0 ? (
            <p className="p-8 text-center text-gray-500">
              No availability records found. Add your first record above.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-gray-50 text-gray-600">
                  <tr>
                    <th className="px-6 py-4 font-semibold">Employee Code</th>
                    <th className="px-6 py-4 font-semibold">Employee Name</th>
                    <th className="px-6 py-4 font-semibold">Date</th>
                    <th className="px-6 py-4 font-semibold">Status</th>
                    <th className="px-6 py-4 font-semibold">Reason</th>
                    <th className="px-6 py-4 font-semibold">Actions</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-gray-100">
                  {availabilities.map((item) => (
                    <tr key={item.id} className="hover:bg-gray-50">
                      <td className="px-6 py-4 font-medium text-gray-900">
                        {item.employee.employeeCode}
                      </td>

                      <td className="px-6 py-4 text-gray-700">
                        {item.employee.fullName}
                      </td>

                      <td className="px-6 py-4 text-gray-700">
                        {new Date(item.date).toLocaleDateString("en-IN", {
                          day: "2-digit",
                          month: "short",
                          year: "numeric",
                          timeZone: "UTC",
                        })}
                      </td>

                      <td className="px-6 py-4">
                        <span
                          className={`rounded-full px-3 py-1 text-xs font-semibold ${
                            item.status === "AVAILABLE"
                              ? "bg-green-50 text-green-700"
                              : "bg-red-50 text-red-700"
                          }`}
                        >
                          {item.status}
                        </span>
                      </td>

                      <td className="px-6 py-4 text-gray-600">
                        {item.reason || "-"}
                      </td>

                      <td className="px-6 py-4">
                        <div className="flex gap-3">
                          <button
                            onClick={() => handleEdit(item)}
                            className="font-medium text-blue-600 hover:text-blue-800"
                          >
                            Edit
                          </button>

                          <button
                            onClick={() => handleDelete(item.id)}
                            className="font-medium text-red-600 hover:text-red-800"
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

      </div>
    </div>
  );
}
