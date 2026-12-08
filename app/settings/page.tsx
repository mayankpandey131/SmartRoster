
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

type DayOfWeek =
  | "MONDAY"
  | "TUESDAY"
  | "WEDNESDAY"
  | "THURSDAY"
  | "FRIDAY"
  | "SATURDAY"
  | "SUNDAY";

type OperatingRule = {
  id: string;
  brandId: string;
  processId: string;
  dayOfWeek: DayOfWeek;
  isOperating: boolean;
  minimumStaff: number;
  operatesOnHolidays: boolean;
};

type RuleForm = {
  id?: string;
  isOperating: boolean;
  minimumStaff: number;
  operatesOnHolidays: boolean;
};

const days: { value: DayOfWeek; label: string }[] = [
  { value: "MONDAY", label: "Monday" },
  { value: "TUESDAY", label: "Tuesday" },
  { value: "WEDNESDAY", label: "Wednesday" },
  { value: "THURSDAY", label: "Thursday" },
  { value: "FRIDAY", label: "Friday" },
  { value: "SATURDAY", label: "Saturday" },
  { value: "SUNDAY", label: "Sunday" },
];

const emptyRule: RuleForm = {
  isOperating: true,
  minimumStaff: 1,
  operatesOnHolidays: false,
};

function getList<T>(result: unknown): T[] {
  if (Array.isArray(result)) return result as T[];

  if (result && typeof result === "object") {
    const data = result as Record<string, unknown>;

    if (Array.isArray(data.data)) return data.data as T[];
    if (Array.isArray(data.brands)) return data.brands as T[];
    if (Array.isArray(data.processes)) return data.processes as T[];
  }

  return [];
}

export default function SettingsPage() {
  const [brands, setBrands] = useState<Brand[]>([]);
  const [processes, setProcesses] = useState<Process[]>([]);

  const [brandId, setBrandId] = useState("");
  const [processId, setProcessId] = useState("");

  const [rules, setRules] = useState<
    Partial<Record<DayOfWeek, OperatingRule>>
  >({});

  const [forms, setForms] = useState<
    Record<DayOfWeek, RuleForm>
  >({
    MONDAY: { ...emptyRule },
    TUESDAY: { ...emptyRule },
    WEDNESDAY: { ...emptyRule },
    THURSDAY: { ...emptyRule },
    FRIDAY: { ...emptyRule },
    SATURDAY: { ...emptyRule },
    SUNDAY: { ...emptyRule, isOperating: false, minimumStaff: 0 },
  });

  const [loading, setLoading] = useState(true);
  const [savingDay, setSavingDay] = useState<DayOfWeek | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function readResponse(response: Response) {
    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.message || "Something went wrong");
    }

    return result;
  }

  // Load brands and processes
  useEffect(() => {
    async function loadOptions() {
      try {
        setLoading(true);
        setError("");

        const [brandResponse, processResponse] = await Promise.all([
          fetch("/api/brands"),
          fetch("/api/processes"),
        ]);

        const [brandResult, processResult] = await Promise.all([
          readResponse(brandResponse),
          readResponse(processResponse),
        ]);

        const brandList = getList<Brand>(brandResult);
        const processList = getList<Process>(processResult);

        setBrands(brandList);
        setProcesses(processList);

        if (brandList.length > 0) setBrandId(brandList[0].id);
        if (processList.length > 0) setProcessId(processList[0].id);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Failed to load settings"
        );
      } finally {
        setLoading(false);
      }
    }

    loadOptions();
  }, []);

  // Load rules whenever brand or process changes
  useEffect(() => {
    if (!brandId || !processId) {
      setRules({});
      return;
    }

    let cancelled = false;

    async function loadRules() {
      try {
        setError("");
        setMessage("");

        const params = new URLSearchParams({
          brandId,
          processId,
        });

        const response = await fetch(
          `/api/operating-rules?${params.toString()}`
        );

        const result = await readResponse(response);

        if (cancelled) return;

        const ruleList = getList<OperatingRule>(result);

        const ruleMap: Partial<
          Record<DayOfWeek, OperatingRule>
        > = {};

        const nextForms = { ...forms };

        for (const rule of ruleList) {
          ruleMap[rule.dayOfWeek] = rule;

          nextForms[rule.dayOfWeek] = {
            id: rule.id,
            isOperating: rule.isOperating,
            minimumStaff: rule.minimumStaff,
            operatesOnHolidays: rule.operatesOnHolidays,
          };
        }

        for (const day of days) {
          if (!ruleMap[day.value]) {
            nextForms[day.value] = {
              ...emptyRule,
              ...(day.value === "SUNDAY"
                ? { isOperating: false, minimumStaff: 0 }
                : {}),
            };
          }
        }

        setRules(ruleMap);
        setForms(nextForms);
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Failed to load operating rules"
          );
        }
      }
    }

    loadRules();

    return () => {
      cancelled = true;
    };
  }, [brandId, processId]);

  function updateForm(
    day: DayOfWeek,
    field: keyof RuleForm,
    value: string | number | boolean
  ) {
    setForms((previous) => {
      const current = previous[day];

      const updated = {
        ...current,
        [field]: value,
      };

      if (field === "isOperating" && value === false) {
        updated.minimumStaff = 0;
      }

      if (field === "isOperating" && value === true) {
        updated.minimumStaff = Math.max(1, current.minimumStaff);
      }

      return {
        ...previous,
        [day]: updated,
      };
    });
  }

  async function saveRule(day: DayOfWeek) {
    const form = forms[day];

    if (!brandId || !processId) {
      setError("Please select a brand and process.");
      return;
    }

    if (
      !Number.isInteger(form.minimumStaff) ||
      form.minimumStaff < 0 ||
      (!form.isOperating && form.minimumStaff !== 0)
    ) {
      setError("Please enter a valid minimum staff value.");
      return;
    }

    try {
      setSavingDay(day);
      setError("");
      setMessage("");

      const method = form.id ? "PUT" : "POST";

      const body = {
        ...(form.id ? { id: form.id } : { brandId, processId }),
        dayOfWeek: day,
        isOperating: form.isOperating,
        minimumStaff: form.minimumStaff,
        operatesOnHolidays: form.operatesOnHolidays,
      };

      const response = await fetch("/api/operating-rules", {
        method,
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      });

      const result = await readResponse(response);

      const savedRule = result.rule as OperatingRule;

      setRules((previous) => ({
        ...previous,
        [day]: savedRule,
      }));

      setForms((previous) => ({
        ...previous,
        [day]: {
          id: savedRule.id,
          isOperating: savedRule.isOperating,
          minimumStaff: savedRule.minimumStaff,
          operatesOnHolidays: savedRule.operatesOnHolidays,
        },
      }));

      setMessage(`${day.replace("_", " ")} rule saved successfully.`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to save rule"
      );
    } finally {
      setSavingDay(null);
    }
  }

  async function deleteRule(day: DayOfWeek) {
    const rule = rules[day];

    if (!rule) return;

    const confirmed = window.confirm(
      `Delete the ${day} operating rule?`
    );

    if (!confirmed) return;

    try {
      setSavingDay(day);
      setError("");
      setMessage("");

      const response = await fetch(
        `/api/operating-rules?id=${encodeURIComponent(rule.id)}`,
        { method: "DELETE" }
      );

      await readResponse(response);

      setRules((previous) => {
        const updated = { ...previous };
        delete updated[day];
        return updated;
      });

      setForms((previous) => ({
        ...previous,
        [day]: {
          ...emptyRule,
          ...(day === "SUNDAY"
            ? { isOperating: false, minimumStaff: 0 }
            : {}),
        },
      }));

      setMessage(`${day} rule deleted successfully.`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to delete rule"
      );
    } finally {
      setSavingDay(null);
    }
  }

  if (loading) {
    return (
      <div className="p-8 text-gray-600">
        Loading settings...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="mx-auto max-w-6xl space-y-6">

        <div>
          <h1 className="text-3xl font-bold text-gray-900">
            Settings
          </h1>
          <p className="mt-2 text-gray-600">
            Configure operating rules for each brand and process.
          </p>
        </div>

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

        <div className="rounded-xl border bg-white p-6 shadow-sm space-y-5">
          <h2 className="text-xl font-semibold">
            Select Brand & Process
          </h2>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">

            <div>
              <label className="mb-2 block text-sm font-medium">
                Brand
              </label>

              <select
                value={brandId}
                onChange={(e) => setBrandId(e.target.value)}
                className="w-full rounded-lg border bg-white px-4 py-3"
              >
                <option value="">Select Brand</option>
                {brands.map((brand) => (
                  <option key={brand.id} value={brand.id}>
                    {brand.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-2 block text-sm font-medium">
                Process
              </label>

              <select
                value={processId}
                onChange={(e) => setProcessId(e.target.value)}
                className="w-full rounded-lg border bg-white px-4 py-3"
              >
                <option value="">Select Process</option>
                {processes.map((process) => (
                  <option key={process.id} value={process.id}>
                    {process.name}
                  </option>
                ))}
              </select>
            </div>

          </div>
        </div>

        {brandId && processId && (
          <div className="rounded-xl border bg-white p-6 shadow-sm">

            <div className="mb-6">
              <h2 className="text-xl font-semibold">
                Weekly Operating Rules
              </h2>

              <p className="mt-1 text-sm text-gray-500">
                Configure staffing requirements for each day.
                Save each day separately.
              </p>
            </div>

            <div className="space-y-5">
              {days.map((day) => {
                const form = forms[day.value];
                const existingRule = rules[day.value];

                return (
                  <div
                    key={day.value}
                    className="rounded-xl border p-5"
                  >

                    <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-lg font-semibold">
                        {day.label}
                      </h3>

                      <span
                        className={`rounded-full px-3 py-1 text-xs font-semibold ${
                          existingRule
                            ? "bg-green-100 text-green-700"
                            : "bg-yellow-100 text-yellow-700"
                        }`}
                      >
                        {existingRule ? "Configured" : "Not Configured"}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 gap-4 md:grid-cols-3">

                      <div>
                        <label className="mb-2 block text-sm font-medium">
                          Process Operating?
                        </label>

                        <select
                          value={String(form.isOperating)}
                          onChange={(e) =>
                            updateForm(
                              day.value,
                              "isOperating",
                              e.target.value === "true"
                            )
                          }
                          className="w-full rounded-lg border bg-white px-3 py-3"
                        >
                          <option value="true">Yes</option>
                          <option value="false">No</option>
                        </select>
                      </div>

                      <div>
                        <label className="mb-2 block text-sm font-medium">
                          Minimum Staff Required
                        </label>

                        <input
                          type="number"
                          min="0"
                          disabled={!form.isOperating}
                          value={form.minimumStaff}
                          onChange={(e) =>
                            updateForm(
                              day.value,
                              "minimumStaff",
                              Number(e.target.value)
                            )
                          }
                          className="w-full rounded-lg border px-3 py-3 disabled:bg-gray-100"
                        />
                      </div>

                      <div>
                        <label className="mb-2 block text-sm font-medium">
                          Operates on Holidays?
                        </label>

                        <select
                          value={String(form.operatesOnHolidays)}
                          onChange={(e) =>
                            updateForm(
                              day.value,
                              "operatesOnHolidays",
                              e.target.value === "true"
                            )
                          }
                          className="w-full rounded-lg border bg-white px-3 py-3"
                        >
                          <option value="false">No</option>
                          <option value="true">Yes</option>
                        </select>
                      </div>

                    </div>

                    <div className="mt-4 flex flex-wrap gap-3">

                      <button
                        type="button"
                        onClick={() => saveRule(day.value)}
                        disabled={savingDay !== null}
                        className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
                      >
                        {savingDay === day.value
                          ? "Saving..."
                          : existingRule
                            ? "Update Rule"
                            : "Save Rule"}
                      </button>

                      {existingRule && (
                        <button
                          type="button"
                          onClick={() => deleteRule(day.value)}
                          disabled={savingDay !== null}
                          className="rounded-lg bg-red-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50"
                        >
                          Delete
                        </button>
                      )}

                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {(!brands.length || !processes.length) && (
          <div className="rounded-lg border border-yellow-200 bg-yellow-50 p-4 text-yellow-800">
            Please create at least one Brand and one Process before configuring operating rules.
          </div>
        )}

      </div>
    </div>
  );
}
