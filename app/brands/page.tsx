
"use client";

import { useEffect, useState } from "react";

type Brand = {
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

export default function BrandsPage() {
  const [brands, setBrands] = useState<Brand[]>([]);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function fetchBrands() {
    try {
      setLoading(true);

      const response = await fetch("/api/brands");
      const result = await readApiResponse(response);

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to load brands");
      }

      setBrands(result.data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Something went wrong"
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchBrands();
  }, []);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setSuccess("");

    if (!name.trim()) {
      setError("Brand name is required");
      return;
    }

    try {
      setSaving(true);

      const response = await fetch("/api/brands", {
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
        throw new Error(result.message || "Unable to save brand");
      }

      setName("");
      setDescription("");
      setEditingId(null);

      setSuccess(result.message || "Brand saved successfully");

      await fetchBrands();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Something went wrong"
      );
    } finally {
      setSaving(false);
    }
  }

  function handleEdit(brand: Brand) {
    setEditingId(brand.id);
    setName(brand.name);
    setDescription(brand.description || "");
    setError("");
    setSuccess("");

    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function handleCancel() {
    setEditingId(null);
    setName("");
    setDescription("");
    setError("");
  }

  async function handleDelete(id: string) {
    const confirmed = window.confirm(
      "Are you sure you want to delete this brand?"
    );

    if (!confirmed) return;

    try {
      setError("");
      setSuccess("");

      const response = await fetch(
        `/api/brands?id=${encodeURIComponent(id)}`,
        {
          method: "DELETE",
        }
      );

      const result = await readApiResponse(response);

      if (!response.ok || result.success === false) {
        throw new Error(result.message || "Unable to delete brand");
      }

      setSuccess(result.message || "Brand deleted successfully");

      if (editingId === id) {
        handleCancel();
      }

      await fetchBrands();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Something went wrong"
      );
    }
  }

  return (
    <main className="min-h-screen bg-slate-100 p-6 md:p-10">
      <div className="mx-auto max-w-7xl">

        <div className="mb-8">
          <p className="text-sm font-medium text-blue-600">
            SMART ROSTER MANAGEMENT
          </p>

          <h1 className="mt-2 text-3xl font-bold text-slate-900">
            Brand Management
          </h1>

          <p className="mt-2 text-slate-500">
            Manage the brands handled by your organization.
          </p>
        </div>

        {error && (
          <div className="mb-5 rounded-lg bg-red-100 p-4 text-red-700">
            {error}
          </div>
        )}

        {success && (
          <div className="mb-5 rounded-lg bg-green-100 p-4 text-green-700">
            {success}
          </div>
        )}

        <section className="mb-8 rounded-xl border bg-white p-6 shadow-sm">
          <h2 className="mb-5 text-xl font-bold text-slate-900">
            {editingId ? "Edit Brand" : "Add New Brand"}
          </h2>

          <form onSubmit={handleSubmit} className="space-y-4">

            <div>
              <label className="mb-2 block text-sm font-medium text-slate-700">
                Brand Name
              </label>

              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Fashion Hub"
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
                placeholder="Describe the brand and its business"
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
                    ? "Update Brand"
                    : "Add Brand"}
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

        <section className="overflow-hidden rounded-xl border bg-white shadow-sm">

          <div className="border-b p-6">
            <h2 className="text-xl font-bold text-slate-900">
              All Brands
            </h2>

            <p className="mt-1 text-sm text-slate-500">
              {brands.length} brands registered
            </p>
          </div>

          {loading ? (
            <p className="p-6 text-slate-500">Loading brands...</p>
          ) : brands.length === 0 ? (
            <p className="p-6 text-slate-500">
              No brands found. Create your first brand above.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="bg-slate-50 text-sm text-slate-600">
                  <tr>
                    <th className="p-4">Brand Name</th>
                    <th className="p-4">Description</th>
                    <th className="p-4">Created At</th>
                    <th className="p-4">Actions</th>
                  </tr>
                </thead>

                <tbody>
                  {brands.map((brand) => (
                    <tr key={brand.id} className="border-t">

                      <td className="p-4 font-semibold text-slate-900">
                        {brand.name}
                      </td>

                      <td className="p-4 text-slate-600">
                        {brand.description || "No description"}
                      </td>

                      <td className="p-4 text-slate-600">
                        {new Date(brand.createdAt).toLocaleDateString()}
                      </td>

                      <td className="p-4">
                        <div className="flex gap-3">
                          <button
                            onClick={() => handleEdit(brand)}
                            className="rounded-md bg-blue-50 px-3 py-2 text-blue-700 hover:bg-blue-100"
                          >
                            Edit
                          </button>

                          <button
                            onClick={() => handleDelete(brand.id)}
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
