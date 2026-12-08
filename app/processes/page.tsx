
"use client";

import { useEffect, useState } from "react";

type Process = {
  id: string;
  name: string;
  description: string | null;
  createdAt: string;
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

export default function ProcessesPage() {
  const [processes, setProcesses] = useState<Process[]>([]);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");

  const [editingId, setEditingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // Fetch all processes
  async function fetchProcesses() {
    try {
      setLoading(true);

      const response = await fetch("/api/processes");
      const result = await readApiResponse(response);

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to load processes");
      }

      setProcesses(result.data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Something went wrong"
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchProcesses();
  }, []);

  // Add or Update process
  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    setError("");
    setSuccess("");

    if (!name.trim()) {
      setError("Process name is required");
      return;
    }

    try {
      setSaving(true);

      const response = await fetch("/api/processes", {
        method: editingId ? "PUT" : "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          id: editingId,
          name: name.trim(),
          description: description.trim(),
        }),
      });

      const result = await readApiResponse(response);

      if (!response.ok || result.success === false) {
        throw new Error(result.message || "Unable to save process");
      }

      setName("");
      setDescription("");
      setEditingId(null);

      setSuccess(result.message || "Process saved successfully");

      await fetchProcesses();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Something went wrong"
      );
    } finally {
      setSaving(false);
    }
  }

  // Edit process
  function handleEdit(process: Process) {
    setEditingId(process.id);
    setName(process.name);
    setDescription(process.description || "");

    setError("");
    setSuccess("");

    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // Cancel editing
  function handleCancel() {
    setEditingId(null);
    setName("");
    setDescription("");
    setError("");
  }

  // Delete process
  async function handleDelete(id: string) {
    const confirmed = window.confirm(
      "Are you sure you want to delete this process?"
    );

    if (!confirmed) return;

    try {
      setError("");
      setSuccess("");

      const response = await fetch(
        `/api/processes?id=${encodeURIComponent(id)}`,
        {
          method: "DELETE",
        }
      );

      const result = await readApiResponse(response);

      if (!response.ok || result.success === false) {
        throw new Error(result.message || "Unable to delete process");
      }

      setSuccess(result.message || "Process deleted successfully");

      if (editingId === id) {
        handleCancel();
      }

      await fetchProcesses();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Something went wrong"
      );
    }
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
            Process Management
          </h1>

          <p className="mt-2 text-slate-500">
            Create and manage operational processes.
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

        {/* Add / Edit Form */}
        <section className="mb-8 rounded-xl border bg-white p-6 shadow-sm">

          <h2 className="mb-5 text-xl font-bold text-slate-900">
            {editingId ? "Edit Process" : "Add New Process"}
          </h2>

          <form onSubmit={handleSubmit} className="space-y-4">

            <div>
              <label className="mb-2 block text-sm font-medium text-slate-700">
                Process Name
              </label>

              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Customer Support"
                className="w-full rounded-lg border border-slate-300 px-4 py-3 outline-none focus:border-blue-500"
                required
              />
            </div>

            <div>
              <label className="mb-2 block text-sm font-medium text-slate-700">
                Description
              </label>

              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe the process responsibilities"
                rows={3}
                className="w-full rounded-lg border border-slate-300 px-4 py-3 outline-none focus:border-blue-500"
              />
            </div>

            <div className="flex gap-3">

              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-blue-600 px-6 py-3 font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {saving
                  ? "Saving..."
                  : editingId
                    ? "Update Process"
                    : "Add Process"}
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

        {/* All Processes */}
        <section className="overflow-hidden rounded-xl border bg-white shadow-sm">

          <div className="border-b p-6">
            <h2 className="text-xl font-bold text-slate-900">
              All Processes
            </h2>

            <p className="mt-1 text-sm text-slate-500">
              {processes.length} processes registered
            </p>
          </div>

          {loading ? (
            <p className="p-6 text-slate-500">
              Loading processes...
            </p>
          ) : processes.length === 0 ? (
            <p className="p-6 text-slate-500">
              No processes found. Create your first process above.
            </p>
          ) : (
            <div className="overflow-x-auto">

              <table className="w-full text-left">

                <thead className="bg-slate-50 text-sm text-slate-600">
                  <tr>
                    <th className="p-4">Process Name</th>
                    <th className="p-4">Description</th>
                    <th className="p-4">Created At</th>
                    <th className="p-4">Actions</th>
                  </tr>
                </thead>

                <tbody>
                  {processes.map((process) => (
                    <tr key={process.id} className="border-t">

                      <td className="p-4 font-semibold text-slate-900">
                        {process.name}
                      </td>

                      <td className="p-4 text-slate-600">
                        {process.description || "No description"}
                      </td>

                      <td className="p-4 text-slate-600">
                        {new Date(process.createdAt).toLocaleDateString()}
                      </td>

                      <td className="p-4">
                        <div className="flex gap-3">

                          <button
                            onClick={() => handleEdit(process)}
                            className="rounded-md bg-blue-50 px-3 py-2 text-blue-700 hover:bg-blue-100"
                          >
                            Edit
                          </button>

                          <button
                            onClick={() => handleDelete(process.id)}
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
