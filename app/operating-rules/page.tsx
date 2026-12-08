
"use client";

import { useEffect, useState } from "react";

type Brand = {
  id: string;
  name: string;
};

type Process = {
  id: string;
  name: string;
};

type OperatingRule = {
  id: string;
  brandId: string;
  processId: string;
  dayOfWeek: string;
  isOperating: boolean;
  minimumStaff: number;
  operatesOnHolidays: boolean;
  brand: {
    id: string;
    name: string;
  };
  process: {
    id: string;
    name: string;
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

export default function OperatingRulesPage() {
  const [brands, setBrands] = useState<Brand[]>([]);
  const [processes, setProcesses] = useState<Process[]>([]);
  const [rules, setRules] = useState<OperatingRule[]>([]);

  const [brandId, setBrandId] = useState("");
  const [processId, setProcessId] = useState("");
  const [dayOfWeek, setDayOfWeek] = useState("MONDAY");
  const [isOperating, setIsOperating] = useState(true);
  const [minimumStaff, setMinimumStaff] = useState(1);
  const [operatesOnHolidays, setOperatesOnHolidays] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [pageLoading, setPageLoading] = useState(true);

  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function loadData() {
    try {
      setPageLoading(true);
      setError("");

      const [brandResponse, processResponse, ruleResponse] =
        await Promise.all([
          fetch("/api/brands"),
          fetch("/api/processes"),
          fetch("/api/operating-rules"),
        ]);

      if (
        !brandResponse.ok ||
        !processResponse.ok ||
        !ruleResponse.ok
      ) {
        throw new Error("Failed to load configuration data");
      }

      const brandData = await brandResponse.json();
      const processData = await processResponse.json();
      const ruleData = await ruleResponse.json();

    setBrands(
  Array.isArray(brandData)
    ? brandData
    : Array.isArray(brandData.data)
    ? brandData.data
    : []
);

setProcesses(
  Array.isArray(processData)
    ? processData
    : Array.isArray(processData.data)
    ? processData.data
    : []
);

setRules(
  Array.isArray(ruleData)
    ? ruleData
    : Array.isArray(ruleData.data)
    ? ruleData.data
    : []
);
    } catch (err) {
      console.error(err);
      setError("Unable to load brands, processes or operating rules.");
    } finally {
      setPageLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, []);

  function resetForm() {
    setBrandId("");
    setProcessId("");
    setDayOfWeek("MONDAY");
    setIsOperating(true);
    setMinimumStaff(1);
    setOperatesOnHolidays(false);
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
            dayOfWeek,
            isOperating,
            minimumStaff: isOperating ? minimumStaff : 0,
            operatesOnHolidays,
          }
        : {
            brandId,
            processId,
            dayOfWeek,
            isOperating,
            minimumStaff: isOperating ? minimumStaff : 0,
            operatesOnHolidays,
          };

      const response = await fetch("/api/operating-rules", {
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

  function handleEdit(rule: OperatingRule) {
    setEditingId(rule.id);
    setBrandId(rule.brandId);
    setProcessId(rule.processId);
    setDayOfWeek(rule.dayOfWeek);
    setIsOperating(rule.isOperating);
    setMinimumStaff(rule.minimumStaff);
    setOperatesOnHolidays(rule.operatesOnHolidays);

    setMessage("");
    setError("");

    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleDelete(id: string) {
    const confirmed = window.confirm(
      "Are you sure you want to delete this operating rule?"
    );

    if (!confirmed) return;

    setMessage("");
    setError("");

    try {
      const response = await fetch(
        `/api/operating-rules?id=${encodeURIComponent(id)}`,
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
      <div className="mx-auto max-w-7xl space-y-6">

        {/* Header */}
        <div>
          <h1 className="text-3xl font-bold text-gray-900">
            Operating Rules Management
          </h1>
          <p className="mt-2 text-gray-600">
            Configure operating days and minimum staffing for each brand and process.
          </p>
        </div>

        {/* Statistics */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-xl border bg-white p-5 shadow-sm">
            <p className="text-sm text-gray-500">Total Rules</p>
            <h2 className="mt-2 text-3xl font-bold text-gray-900">
              {rules.length}
            </h2>
          </div>

          <div className="rounded-xl border bg-white p-5 shadow-sm">
            <p className="text-sm text-gray-500">Operating Rules</p>
            <h2 className="mt-2 text-3xl font-bold text-green-600">
              {rules.filter((rule) => rule.isOperating).length}
            </h2>
          </div>

          <div className="rounded-xl border bg-white p-5 shadow-sm">
            <p className="text-sm text-gray-500">Non-Operating Rules</p>
            <h2 className="mt-2 text-3xl font-bold text-red-600">
              {rules.filter((rule) => !rule.isOperating).length}
            </h2>
          </div>
        </div>

        {/* Form */}
        <div className="rounded-xl border bg-white p-6 shadow-sm">
          <h2 className="mb-5 text-xl font-semibold text-gray-900">
            {editingId ? "Update Operating Rule" : "Create Operating Rule"}
          </h2>

          <form onSubmit={handleSubmit} className="space-y-5">

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">

              {/* Brand */}
              <div>
                <label className="mb-2 block text-sm font-medium text-gray-700">
                  Select Brand
                </label>

                <select
                  value={brandId}
                  onChange={(e) => setBrandId(e.target.value)}
                  disabled={!!editingId}
                  required
                  className="w-full rounded-lg border border-gray-300 bg-white px-4 py-3 text-gray-900 outline-none focus:border-blue-500"
                >
                  <option value="">Choose a brand</option>

                  {brands.map((brand) => (
                    <option key={brand.id} value={brand.id}>
                      {brand.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Process */}
              <div>
                <label className="mb-2 block text-sm font-medium text-gray-700">
                  Select Process
                </label>

                <select
                  value={processId}
                  onChange={(e) => setProcessId(e.target.value)}
                  disabled={!!editingId}
                  required
                  className="w-full rounded-lg border border-gray-300 bg-white px-4 py-3 text-gray-900 outline-none focus:border-blue-500"
                >
                  <option value="">Choose a process</option>

                  {processes.map((process) => (
                    <option key={process.id} value={process.id}>
                      {process.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Day */}
              <div>
                <label className="mb-2 block text-sm font-medium text-gray-700">
                  Day of Week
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

              {/* Minimum Staff */}
              <div>
                <label className="mb-2 block text-sm font-medium text-gray-700">
                  Minimum Staff Required
                </label>

                <input
                  type="number"
                  min="0"
                  value={minimumStaff}
                  disabled={!isOperating}
                  onChange={(e) =>
                    setMinimumStaff(Math.max(0, Number(e.target.value)))
                  }
                  required
                  className="w-full rounded-lg border border-gray-300 px-4 py-3 text-gray-900 outline-none focus:border-blue-500 disabled:bg-gray-100"
                />
              </div>
            </div>

            {/* Operating toggle */}
            <div className="rounded-lg border border-gray-200 p-4">
              <label className="flex cursor-pointer items-center gap-3">
                <input
                  type="checkbox"
                  checked={isOperating}
                  onChange={(e) => {
                    setIsOperating(e.target.checked);

                    if (!e.target.checked) {
                      setMinimumStaff(0);
                    } else if (minimumStaff === 0) {
                      setMinimumStaff(1);
                    }
                  }}
                  className="h-5 w-5 accent-blue-600"
                />

                <span className="font-medium text-gray-800">
                  This process operates on this day
                </span>
              </label>
            </div>

            {/* Holiday operation */}
            <div className="rounded-lg border border-gray-200 p-4">
              <label className="flex cursor-pointer items-center gap-3">
                <input
                  type="checkbox"
                  checked={operatesOnHolidays}
                  onChange={(e) =>
                    setOperatesOnHolidays(e.target.checked)
                  }
                  className="h-5 w-5 accent-blue-600"
                />

                <span className="font-medium text-gray-800">
                  Allow this process to operate on company holidays
                </span>
              </label>
            </div>

            {editingId && (
              <p className="text-sm text-gray-500">
                Brand and process cannot be changed while editing a rule.
              </p>
            )}

            <div className="flex flex-wrap gap-3">
              <button
                type="submit"
                disabled={
                  loading ||
                  (!editingId && (!brandId || !processId))
                }
                className="rounded-lg bg-blue-600 px-6 py-3 font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {loading
                  ? "Please wait..."
                  : editingId
                  ? "Update Rule"
                  : "Create Rule"}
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

        {/* Rules Table */}
        <div className="overflow-hidden rounded-xl border bg-white shadow-sm">
          <div className="border-b p-6">
            <h2 className="text-xl font-semibold text-gray-900">
              Existing Operating Rules
            </h2>
            <p className="mt-1 text-sm text-gray-500">
              View and manage all brand-process operating configurations.
            </p>
          </div>

          {pageLoading ? (
            <p className="p-8 text-center text-gray-500">
              Loading operating rules...
            </p>
          ) : rules.length === 0 ? (
            <p className="p-8 text-center text-gray-500">
              No operating rules found. Create your first rule above.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-gray-50 text-gray-600">
                  <tr>
                    <th className="px-5 py-4 font-semibold">Brand</th>
                    <th className="px-5 py-4 font-semibold">Process</th>
                    <th className="px-5 py-4 font-semibold">Day</th>
                    <th className="px-5 py-4 font-semibold">Operating</th>
                    <th className="px-5 py-4 font-semibold">Min Staff</th>
                    <th className="px-5 py-4 font-semibold">Holiday</th>
                    <th className="px-5 py-4 font-semibold">Actions</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-gray-100">
                  {rules.map((rule) => (
                    <tr key={rule.id} className="hover:bg-gray-50">
                      <td className="px-5 py-4 font-medium text-gray-900">
                        {rule.brand.name}
                      </td>

                      <td className="px-5 py-4 text-gray-700">
                        {rule.process.name}
                      </td>

                      <td className="px-5 py-4 text-gray-700">
                        {rule.dayOfWeek}
                      </td>

                      <td className="px-5 py-4">
                        <span
                          className={`rounded-full px-3 py-1 text-xs font-semibold ${
                            rule.isOperating
                              ? "bg-green-50 text-green-700"
                              : "bg-red-50 text-red-700"
                          }`}
                        >
                          {rule.isOperating ? "Yes" : "No"}
                        </span>
                      </td>

                      <td className="px-5 py-4 text-gray-700">
                        {rule.minimumStaff}
                      </td>

                      <td className="px-5 py-4 text-gray-700">
                        {rule.operatesOnHolidays ? "Allowed" : "Not Allowed"}
                      </td>

                      <td className="px-5 py-4">
                        <div className="flex gap-3">
                          <button
                            onClick={() => handleEdit(rule)}
                            className="font-medium text-blue-600 hover:text-blue-800"
                          >
                            Edit
                          </button>

                          <button
                            onClick={() => handleDelete(rule.id)}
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
