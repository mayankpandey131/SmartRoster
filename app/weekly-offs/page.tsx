
"use client";

import { useEffect, useState } from "react";

type Employee = {
  id: string;
  employeeCode: string;
  fullName: string;
  status: string;
};

type WeeklyOff = {
  id: string;
  employeeId: string;
  dayOfWeek: string;
  employee: {
    id: string;
    employeeCode: string;
    fullName: string;
    email: string;
  };
};

const days = [
  "MONDAY",
  "TUESDAY",
  "WEDNESDAY",
  "THURSDAY",
  "FRIDAY",
  "SATURDAY",
  "SUNDAY",
];

export default function WeeklyOffPage() {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [weeklyOffs, setWeeklyOffs] = useState<WeeklyOff[]>([]);

  const [employeeId, setEmployeeId] = useState("");
  const [dayOfWeek, setDayOfWeek] = useState("SUNDAY");

  const [editingId, setEditingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [pageLoading, setPageLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function loadData() {
    try {
      setPageLoading(true);
      setError("");

      const [employeeResponse, weeklyOffResponse] = await Promise.all([
        fetch("/api/employees"),
        fetch("/api/weekly-offs"),
      ]);

      if (!employeeResponse.ok || !weeklyOffResponse.ok) {
        throw new Error("Failed to load data");
      }

      const employeeResult = await employeeResponse.json();
      const weeklyOffResult = await weeklyOffResponse.json();

      const employeeList = Array.isArray(employeeResult)
        ? employeeResult
        : employeeResult.data || [];

      setEmployees(
        employeeList.filter(
          (employee: Employee) => employee.status === "ACTIVE"
        )
      );

      setWeeklyOffs(weeklyOffResult);
    } catch (err) {
      console.error(err);
      setError("Unable to load employees or weekly offs.");
    } finally {
      setPageLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, []);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    setLoading(true);
    setMessage("");
    setError("");

    try {
      const url = "/api/weekly-offs";
      const method = editingId ? "PUT" : "POST";

      const body = editingId
        ? { id: editingId, dayOfWeek }
        : { employeeId, dayOfWeek };

      const response = await fetch(url, {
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
      setEmployeeId("");
      setDayOfWeek("SUNDAY");
      setEditingId(null);

      await loadData();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Something went wrong"
      );
    } finally {
      setLoading(false);
    }
  }

  function handleEdit(item: WeeklyOff) {
    setEditingId(item.id);
    setEmployeeId(item.employeeId);
    setDayOfWeek(item.dayOfWeek);
    setMessage("");
    setError("");

    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function cancelEdit() {
    setEditingId(null);
    setEmployeeId("");
    setDayOfWeek("SUNDAY");
    setMessage("");
    setError("");
  }

  async function handleDelete(id: string) {
    const confirmed = window.confirm(
      "Are you sure you want to delete this weekly off?"
    );

    if (!confirmed) return;

    setMessage("");
    setError("");

    try {
      const response = await fetch(
        `/api/weekly-offs?id=${encodeURIComponent(id)}`,
        { method: "DELETE" }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Delete failed");
      }

      setMessage(result.message);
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

        {/* Page Header */}
        <div>
          <h1 className="text-3xl font-bold text-gray-900">
            Weekly Off Management
          </h1>
          <p className="mt-2 text-gray-600">
            Manage recurring weekly offs for employees.
          </p>
        </div>

        {/* Statistics */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="rounded-xl border bg-white p-5 shadow-sm">
            <p className="text-sm text-gray-500">
              Total Weekly Off Records
            </p>
            <h2 className="mt-2 text-3xl font-bold text-gray-900">
              {weeklyOffs.length}
            </h2>
          </div>

          <div className="rounded-xl border bg-white p-5 shadow-sm">
            <p className="text-sm text-gray-500">
              Active Employees
            </p>
            <h2 className="mt-2 text-3xl font-bold text-gray-900">
              {employees.length}
            </h2>
          </div>
        </div>

        {/* Add / Edit Form */}
        <div className="rounded-xl border bg-white p-6 shadow-sm">
          <h2 className="mb-5 text-xl font-semibold text-gray-900">
            {editingId ? "Update Weekly Off" : "Add Weekly Off"}
          </h2>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">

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

              <div>
                <label className="mb-2 block text-sm font-medium text-gray-700">
                  Weekly Off Day
                </label>

                <select
                  value={dayOfWeek}
                  onChange={(e) => setDayOfWeek(e.target.value)}
                  required
                  className="w-full rounded-lg border border-gray-300 bg-white px-4 py-3 text-gray-900 outline-none focus:border-blue-500"
                >
                  {days.map((day) => (
                    <option key={day} value={day}>
                      {day.charAt(0) + day.slice(1).toLowerCase()}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {editingId && (
              <p className="text-sm text-gray-500">
                Employee cannot be changed while editing a weekly off.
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
                  ? "Update Weekly Off"
                  : "Add Weekly Off"}
              </button>

              {editingId && (
                <button
                  type="button"
                  onClick={cancelEdit}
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

        {/* Weekly Off Table */}
        <div className="overflow-hidden rounded-xl border bg-white shadow-sm">
          <div className="border-b p-6">
            <h2 className="text-xl font-semibold text-gray-900">
              Employee Weekly Off Records
            </h2>
            <p className="mt-1 text-sm text-gray-500">
              View and manage all recurring weekly offs.
            </p>
          </div>

          {pageLoading ? (
            <p className="p-8 text-center text-gray-500">
              Loading weekly offs...
            </p>
          ) : weeklyOffs.length === 0 ? (
            <p className="p-8 text-center text-gray-500">
              No weekly off records found. Add your first record above.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-gray-50 text-gray-600">
                  <tr>
                    <th className="px-6 py-4 font-semibold">Employee Code</th>
                    <th className="px-6 py-4 font-semibold">Employee Name</th>
                    <th className="px-6 py-4 font-semibold">Weekly Off</th>
                    <th className="px-6 py-4 font-semibold">Actions</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-gray-100">
                  {weeklyOffs.map((item) => (
                    <tr key={item.id} className="hover:bg-gray-50">
                      <td className="px-6 py-4 font-medium text-gray-900">
                        {item.employee.employeeCode}
                      </td>

                      <td className="px-6 py-4 text-gray-700">
                        {item.employee.fullName}
                      </td>

                      <td className="px-6 py-4">
                        <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
                          {item.dayOfWeek}
                        </span>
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
