
"use client";

import { useEffect, useState } from "react";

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

type Employee = {
  id: string;
  fullName: string;
  employeeCode: string;
  email: string;
  status: "ACTIVE" | "INACTIVE";
  podId: string | null;
};

type Pod = {
  id: string;
  name: string;
  description: string | null;
  podLeadId?: string | null;
  podLead?: {
    id: string;
    fullName: string;
    employeeCode: string;
  } | null;
  _count?: {
    employees: number;
  };
};

export default function PodsPage() {
  const [pods, setPods] = useState<Pod[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [podLeadId, setPodLeadId] = useState("");

  const [editingId, setEditingId] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  // Selected pod for viewing team members
  const [selectedPod, setSelectedPod] = useState<Pod | null>(null);

  // Fetch Pods and Employees
  async function fetchData() {
    try {
      setLoading(true);
      setError("");

      const [podResponse, employeeResponse] = await Promise.all([
        fetch("/api/pods", { cache: "no-store" }),
        fetch("/api/employees", { cache: "no-store" }),
      ]);

      const [podResult, employeeResult] = await Promise.all([
        readApiResponse(podResponse),
        readApiResponse(employeeResponse),
      ]);

      if (!podResponse.ok || podResult.success === false) {
        throw new Error(podResult.message || "Unable to load pods");
      }

      if (!employeeResponse.ok || employeeResult.success === false) {
        throw new Error(
          employeeResult.message || "Unable to load employees"
        );
      }

      if (!Array.isArray(podResult.data)) {
        throw new Error("Invalid pods data received");
      }

      if (!Array.isArray(employeeResult.data)) {
        throw new Error("Invalid employees data received");
      }

      setPods(podResult.data);
      setEmployees(employeeResult.data);

    } catch (err) {
      console.error("Fetch data error:", err);

      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong"
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchData();
  }, []);

  // Employees eligible to become the Pod Lead
  const eligiblePodLeads = employees.filter(
    (employee) =>
      employee.status === "ACTIVE" &&
      employee.podId === editingId
  );

  // Get employees belonging to selected pod
  const selectedPodEmployees = selectedPod
    ? employees.filter(
        (employee) => employee.podId === selectedPod.id
      )
    : [];

  // Create or Update Pod
  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");

    if (!name.trim()) {
      setError("Pod name is required");
      return;
    }

    try {
      setSaving(true);

      const response = await fetch("/api/pods", {
        method: editingId ? "PUT" : "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          id: editingId,
          name: name.trim(),
          description: description.trim(),
          ...(editingId ? { podLeadId: podLeadId || null } : {}),
        }),
      });

      const result = await readApiResponse(response);

      if (!response.ok || result.success === false) {
        throw new Error(result.message || "Unable to save pod");
      }

      setName("");
      setDescription("");
      setPodLeadId("");
      setEditingId(null);

      await fetchData();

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

  // Open Edit Form
  function handleEdit(pod: Pod) {
    setEditingId(pod.id);
    setName(pod.name);
    setDescription(pod.description || "");
    setPodLeadId(pod.podLeadId || pod.podLead?.id || "");

    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  }

  // Cancel Form
  function handleCancel() {
    setEditingId(null);
    setName("");
    setDescription("");
    setPodLeadId("");
    setError("");
  }

  // Delete Pod
  async function handleDelete(id: string) {
    const confirmed = window.confirm(
      "Are you sure you want to delete this pod?"
    );

    if (!confirmed) return;

    try {
      setError("");

      const response = await fetch("/api/pods", {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ id }),
      });

      const result = await readApiResponse(response);

      if (!response.ok || result.success === false) {
        throw new Error(result.message || "Unable to delete pod");
      }

      await fetchData();

    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong"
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
            Pod Management
          </h1>

          <p className="mt-2 text-slate-500">
            Create and manage employee teams.
          </p>
        </div>

        {/* Error Message */}
        {error && (
          <div className="mb-5 rounded-lg bg-red-100 p-4 text-red-700">
            {error}
          </div>
        )}

        {/* Create / Edit Pod Form */}
        <section className="mb-8 rounded-xl border bg-white p-6 shadow-sm">

          <h2 className="mb-5 text-xl font-bold text-slate-900">
            {editingId ? "Edit Pod" : "Add New Pod"}
          </h2>

          <form onSubmit={handleSubmit} className="space-y-4">

            {/* Pod Name */}
            <div>
              <label className="mb-2 block text-sm font-medium text-slate-700">
                Pod Name
              </label>

              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Customer Support"
                className="w-full rounded-lg border border-slate-300 px-4 py-3 outline-none focus:border-blue-500"
                required
              />
            </div>

            {/* Description */}
            <div>
              <label className="mb-2 block text-sm font-medium text-slate-700">
                Description
              </label>

              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe the pod responsibilities"
                rows={3}
                className="w-full rounded-lg border border-slate-300 px-4 py-3 outline-none focus:border-blue-500"
              />
            </div>

            {/* Pod Lead - Only while editing */}
            {editingId && (
              <div>
                <label className="mb-2 block text-sm font-medium text-slate-700">
                  Assign Pod Lead
                </label>

                <select
                  value={podLeadId}
                  onChange={(e) => setPodLeadId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-4 py-3 outline-none focus:border-blue-500"
                >
                  <option value="">
                    No Pod Lead Assigned
                  </option>

                  {eligiblePodLeads.map((employee) => (
                    <option
                      key={employee.id}
                      value={employee.id}
                    >
                      {employee.fullName} ({employee.employeeCode})
                    </option>
                  ))}
                </select>

                <p className="mt-2 text-xs text-slate-500">
                  Only active employees assigned to this pod can be selected.
                </p>
              </div>
            )}

            {/* Form Buttons */}
            <div className="flex gap-3">

              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-blue-600 px-6 py-3 font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {saving
                  ? "Saving..."
                  : editingId
                    ? "Update Pod"
                    : "Add Pod"}
              </button>

              {editingId && (
                <button
                  type="button"
                  onClick={handleCancel}
                  className="rounded-lg border px-6 py-3"
                >
                  Cancel
                </button>
              )}

            </div>
          </form>
        </section>

        {/* All Pods */}
        <section className="overflow-hidden rounded-xl border bg-white shadow-sm">

          <div className="border-b p-6">
            <h2 className="text-xl font-bold text-slate-900">
              All Pods
            </h2>

            <p className="mt-1 text-sm text-slate-500">
              {pods.length} pods registered
            </p>
          </div>

          {loading ? (
            <p className="p-6 text-slate-500">
              Loading pods...
            </p>
          ) : pods.length === 0 ? (
            <p className="p-6 text-slate-500">
              No pods found. Create your first pod above.
            </p>
          ) : (
            <div className="overflow-x-auto">

              <table className="w-full text-left">

                <thead className="bg-slate-50 text-sm text-slate-600">
                  <tr>
                    <th className="p-4">Pod Name</th>
                    <th className="p-4">Description</th>
                    <th className="p-4">Pod Lead</th>
                    <th className="p-4">Employees</th>
                    <th className="p-4">Actions</th>
                  </tr>
                </thead>

                <tbody>
                  {pods.map((pod) => (
                    <tr key={pod.id} className="border-t">

                      <td className="p-4 font-semibold text-slate-900">
                        {pod.name}
                      </td>

                      <td className="p-4 text-slate-600">
                        {pod.description || "No description"}
                      </td>

                      <td className="p-4 text-slate-600">
                        {pod.podLead?.fullName || "Not Assigned"}
                      </td>

                      <td className="p-4 text-slate-600">
                        {pod._count?.employees ?? "-"}
                      </td>

                      <td className="p-4">
                        <div className="flex flex-wrap gap-2">

                          {/* View Team Button */}
                          <button
                            type="button"
                            onClick={() => setSelectedPod(pod)}
                            className="rounded-md bg-green-50 px-3 py-2 text-green-700 hover:bg-green-100"
                          >
                            View Team
                          </button>

                          <button
                            type="button"
                            onClick={() => handleEdit(pod)}
                            className="rounded-md bg-blue-50 px-3 py-2 text-blue-700 hover:bg-blue-100"
                          >
                            Edit
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDelete(pod.id)}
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

        {/* View Team Modal */}
        {selectedPod && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
            onClick={() => setSelectedPod(null)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="team-modal-title"
              className="w-full max-w-4xl max-h-[85vh] overflow-y-auto rounded-xl bg-white p-6 shadow-xl"
              onClick={(e) => e.stopPropagation()}
            >

              {/* Modal Header */}
              <div className="mb-6 flex flex-wrap items-start justify-between gap-4">

                <div>
                  <h2
                    id="team-modal-title"
                    className="text-2xl font-bold text-slate-900"
                  >
                    {selectedPod.name} - Team Members
                  </h2>

                  <p className="mt-2 text-sm text-slate-500">
                    Pod Lead: {selectedPod.podLead?.fullName || "Not Assigned"}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedPod(null)}
                  className="rounded-lg bg-slate-100 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-200"
                >
                  Close
                </button>

              </div>

              {/* Team Statistics */}
              <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">

                <div className="rounded-lg bg-blue-50 p-4">
                  <p className="text-sm text-blue-700">
                    Total Employees
                  </p>
                  <p className="mt-2 text-2xl font-bold text-blue-900">
                    {selectedPodEmployees.length}
                  </p>
                </div>

                <div className="rounded-lg bg-green-50 p-4">
                  <p className="text-sm text-green-700">
                    Active Employees
                  </p>
                  <p className="mt-2 text-2xl font-bold text-green-900">
                    {selectedPodEmployees.filter(
                      (employee) => employee.status === "ACTIVE"
                    ).length}
                  </p>
                </div>

                <div className="rounded-lg bg-red-50 p-4">
                  <p className="text-sm text-red-700">
                    Inactive Employees
                  </p>
                  <p className="mt-2 text-2xl font-bold text-red-900">
                    {selectedPodEmployees.filter(
                      (employee) => employee.status === "INACTIVE"
                    ).length}
                  </p>
                </div>

              </div>

              {/* Employee Table */}
              <div className="overflow-x-auto rounded-lg border">

                <table className="w-full text-left text-sm">

                  <thead className="bg-slate-50 text-slate-600">
                    <tr>
                      <th className="p-4">Employee Name</th>
                      <th className="p-4">Employee Code</th>
                      <th className="p-4">Email</th>
                      <th className="p-4">Status</th>
                    </tr>
                  </thead>

                  <tbody className="divide-y">

                    {selectedPodEmployees.map((employee) => (
                      <tr key={employee.id} className="hover:bg-slate-50">

                        <td className="p-4 font-medium text-slate-900">
                          {employee.fullName}
                        </td>

                        <td className="p-4 text-slate-600">
                          {employee.employeeCode}
                        </td>

                        <td className="p-4 text-slate-600">
                          {employee.email}
                        </td>

                        <td className="p-4">
                          <span
                            className={`rounded-full px-3 py-1 text-xs font-semibold ${
                              employee.status === "ACTIVE"
                                ? "bg-green-100 text-green-700"
                                : "bg-red-100 text-red-700"
                            }`}
                          >
                            {employee.status}
                          </span>
                        </td>

                      </tr>
                    ))}

                    {selectedPodEmployees.length === 0 && (
                      <tr>
                        <td
                          colSpan={4}
                          className="p-8 text-center text-slate-500"
                        >
                          No employees assigned to this pod.
                        </td>
                      </tr>
                    )}

                  </tbody>

                </table>
              </div>

              {/* Modal Footer */}
              <div className="mt-6 flex justify-end">
                <button
                  type="button"
                  onClick={() => setSelectedPod(null)}
                  className="rounded-lg bg-slate-900 px-6 py-3 font-medium text-white hover:bg-slate-700"
                >
                  Close
                </button>
              </div>

            </div>
          </div>
        )}

      </div>
    </main>
  );
}
