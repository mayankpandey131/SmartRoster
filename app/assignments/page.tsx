
"use client";

import { useEffect, useState } from "react";

type Employee = {
  id: string;
  employeeCode: string;
  fullName: string;
  status: "ACTIVE" | "INACTIVE";
};

type Brand = {
  id: string;
  name: string;
};

type Process = {
  id: string;
  name: string;
};

type Assignment = {
  id: string;
  employeeId: string;
  brandId: string;
  processId: string;
  employee: Employee;
  brand: Brand;
  process: Process;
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

export default function AssignmentsPage() {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [processes, setProcesses] = useState<Process[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);

  const [employeeId, setEmployeeId] = useState("");
  const [brandId, setBrandId] = useState("");
  const [processId, setProcessId] = useState("");

  const [editingId, setEditingId] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  // Load dropdown data
  async function fetchDropdownData() {
    const [employeeResponse, brandResponse, processResponse] =
      await Promise.all([
        fetch("/api/employees"),
        fetch("/api/brands"),
        fetch("/api/processes"),
      ]);

    const [employeeResult, brandResult, processResult] =
      await Promise.all([
        readApiResponse(employeeResponse),
        readApiResponse(brandResponse),
        readApiResponse(processResponse),
      ]);

    if (
      !employeeResponse.ok ||
      !brandResponse.ok ||
      !processResponse.ok ||
      !employeeResult.success ||
      !brandResult.success ||
      !processResult.success
    ) {
      throw new Error("Unable to load employees, brands or processes");
    }

    setEmployees(
      employeeResult.data.filter(
        (employee: Employee) => employee.status === "ACTIVE"
      )
    );

    setBrands(brandResult.data);
    setProcesses(processResult.data);
  }

  // Load all assignments
  async function fetchAssignments() {
    const response = await fetch("/api/assignments");
    const result = await readApiResponse(response);

    if (!response.ok || !result.success) {
      throw new Error(result.message || "Unable to load assignments");
    }

    setAssignments(result.data);
  }

  // Initial loading
  useEffect(() => {
    async function loadData() {
      try {
        setLoading(true);
        setError("");

        await Promise.all([
          fetchDropdownData(),
          fetchAssignments(),
        ]);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Something went wrong"
        );
      } finally {
        setLoading(false);
      }
    }

    loadData();
  }, []);

  // Reset form
  function resetForm() {
    setEmployeeId("");
    setBrandId("");
    setProcessId("");
    setEditingId(null);
  }

  // Create or update assignment
  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    setError("");
    setMessage("");

    if (!employeeId || !brandId || !processId) {
      setError("Please select employee, brand and process");
      return;
    }

    try {
      setSaving(true);

      const response = await fetch("/api/assignments", {
        method: editingId ? "PUT" : "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          id: editingId,
          employeeId,
          brandId,
          processId,
        }),
      });

      const result = await readApiResponse(response);

      if (!response.ok || result.success === false) {
        throw new Error(result.message || "Unable to save assignment");
      }

      setMessage(
        editingId
          ? "Assignment updated successfully!"
          : "Assignment created successfully!"
      );

      resetForm();
      await fetchAssignments();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Something went wrong"
      );
    } finally {
      setSaving(false);
    }
  }

  // Edit assignment
  function handleEdit(assignment: Assignment) {
    setEditingId(assignment.id);
    setEmployeeId(assignment.employeeId);
    setBrandId(assignment.brandId);
    setProcessId(assignment.processId);

    setError("");
    setMessage("");

    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // Delete assignment
  async function handleDelete(id: string) {
    const confirmed = window.confirm(
      "Are you sure you want to delete this assignment?"
    );

    if (!confirmed) return;

    try {
      setError("");
      setMessage("");

      const response = await fetch("/api/assignments", {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ id }),
      });

      const result = await readApiResponse(response);

      if (!response.ok || result.success === false) {
        throw new Error(result.message || "Unable to delete assignment");
      }

      setMessage("Assignment deleted successfully!");

      if (editingId === id) {
        resetForm();
      }

      await fetchAssignments();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Something went wrong"
      );
    }
  }

  return (
    <main className="min-h-screen bg-slate-100 p-6 md:p-10">
      <div className="mx-auto max-w-7xl">

        {/* Page Header */}
        <div className="mb-8">
          <p className="text-sm font-medium text-blue-600">
            SMART ROSTER MANAGEMENT
          </p>

          <h1 className="mt-2 text-3xl font-bold text-slate-900">
            Assignment Management
          </h1>

          <p className="mt-2 text-slate-500">
            Assign employees to brands and processes.
          </p>
        </div>

        {/* Error Message */}
        {error && (
          <div className="mb-5 rounded-lg bg-red-100 p-4 text-red-700">
            {error}
          </div>
        )}

        {/* Success Message */}
        {message && (
          <div className="mb-5 rounded-lg bg-green-100 p-4 text-green-700">
            {message}
          </div>
        )}

        {/* Assignment Form */}
        <section className="mb-8 rounded-xl border bg-white p-6 shadow-sm">
          <h2 className="mb-5 text-xl font-bold text-slate-900">
            {editingId ? "Edit Assignment" : "Create New Assignment"}
          </h2>

          <form onSubmit={handleSubmit} className="space-y-5">

            {/* Employee Dropdown */}
            <div>
              <label className="mb-2 block text-sm font-medium text-slate-700">
                Select Employee
              </label>

              <select
                value={employeeId}
                onChange={(e) => setEmployeeId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-4 py-3 outline-none focus:border-blue-500"
                required
              >
                <option value="">Choose an employee</option>

                {employees.map((employee) => (
                  <option key={employee.id} value={employee.id}>
                    {employee.fullName} ({employee.employeeCode})
                  </option>
                ))}
              </select>
            </div>

            {/* Brand Dropdown */}
            <div>
              <label className="mb-2 block text-sm font-medium text-slate-700">
                Select Brand
              </label>

              <select
                value={brandId}
                onChange={(e) => setBrandId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-4 py-3 outline-none focus:border-blue-500"
                required
              >
                <option value="">Choose a brand</option>

                {brands.map((brand) => (
                  <option key={brand.id} value={brand.id}>
                    {brand.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Process Dropdown */}
            <div>
              <label className="mb-2 block text-sm font-medium text-slate-700">
                Select Process
              </label>

              <select
                value={processId}
                onChange={(e) => setProcessId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-4 py-3 outline-none focus:border-blue-500"
                required
              >
                <option value="">Choose a process</option>

                {processes.map((process) => (
                  <option key={process.id} value={process.id}>
                    {process.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Buttons */}
            <div className="flex gap-3">
              <button
                type="submit"
                disabled={saving || loading}
                className="rounded-lg bg-blue-600 px-6 py-3 font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {saving
                  ? "Saving..."
                  : editingId
                    ? "Update Assignment"
                    : "Create Assignment"}
              </button>

              {editingId && (
                <button
                  type="button"
                  onClick={() => {
                    resetForm();
                    setError("");
                    setMessage("");
                  }}
                  className="rounded-lg border px-6 py-3"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>
        </section>

        {/* All Assignments */}
        <section className="overflow-hidden rounded-xl border bg-white shadow-sm">

          <div className="border-b p-6">
            <h2 className="text-xl font-bold text-slate-900">
              All Assignments
            </h2>

            <p className="mt-1 text-sm text-slate-500">
              {assignments.length} assignments registered
            </p>
          </div>

          {loading ? (
            <p className="p-6 text-slate-500">
              Loading assignments...
            </p>
          ) : assignments.length === 0 ? (
            <p className="p-6 text-slate-500">
              No assignments found. Create your first assignment above.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left">

                <thead className="bg-slate-50 text-sm text-slate-600">
                  <tr>
                    <th className="p-4">Employee</th>
                    <th className="p-4">Brand</th>
                    <th className="p-4">Process</th>
                    <th className="p-4">Actions</th>
                  </tr>
                </thead>

                <tbody>
                  {assignments.map((assignment) => (
                    <tr key={assignment.id} className="border-t">

                      <td className="p-4">
                        <p className="font-semibold text-slate-900">
                          {assignment.employee.fullName}
                        </p>

                        <p className="text-sm text-slate-500">
                          {assignment.employee.employeeCode}
                        </p>
                      </td>

                      <td className="p-4 text-slate-700">
                        {assignment.brand.name}
                      </td>

                      <td className="p-4 text-slate-700">
                        {assignment.process.name}
                      </td>

                      <td className="p-4">
                        <div className="flex gap-3">

                          <button
                            onClick={() => handleEdit(assignment)}
                            className="rounded-md bg-blue-50 px-3 py-2 text-blue-700 hover:bg-blue-100"
                          >
                            Edit
                          </button>

                          <button
                            onClick={() => handleDelete(assignment.id)}
                            className="rounded-md bg-red-50 px-3 py-2 text-red-700 hover:bg-red-100"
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
        </section>

      </div>
    </main>
  );
}
