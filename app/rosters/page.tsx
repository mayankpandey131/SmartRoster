
"use client";

import { Fragment, useEffect, useState } from "react";

type Roster = {
  id: string;
  month: number;
  year: number;
  status: "DRAFT" | "PUBLISHED";
  shiftStart: string;
  shiftEnd: string;
  breakMinutes: number;
  generatedAt: string | null;
  publishedAt: string | null;
  _count: {
    assignments: number;
  };
};

type RosterAssignment = {
  id: string;
  date: string;
  isManual: boolean;
  notes: string | null;
  employee: {
    id: string;
    employeeCode: string;
    fullName: string;
    email: string;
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

type CoverageGap = {
  date: string;
  brand: string;
  process: string;
  required: number;
  assigned: number;
  missing: number;
  reason: string;
};

type ConfigurationIssue = {
  date?: string;
  brand?: string;
  process?: string;
  reason: string;
};

type GenerationResult = {
  blocked?: boolean;
  generatedAssignments: number;
  preservedManualAssignments: number;
  coverageGaps: CoverageGap[];
  configurationIssues: ConfigurationIssue[];
};

type RosterDetails = Roster & {
  assignments: RosterAssignment[];
};

const monthNames = [
  "January", "February", "March", "April",
  "May", "June", "July", "August",
  "September", "October", "November", "December",
];

function dateLabel(date: string) {
  return new Date(date).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

export default function RostersPage() {
  const [rosters, setRosters] = useState<Roster[]>([]);
  const [month, setMonth] = useState(1);
  const [year, setYear] = useState(2026);

  const [shiftStart, setShiftStart] = useState("09:00");
  const [shiftEnd, setShiftEnd] = useState("18:00");
  const [breakMinutes, setBreakMinutes] = useState(60);

  const [loading, setLoading] = useState(false);
  const [pageLoading, setPageLoading] = useState(true);
  const [selectedRosterId, setSelectedRosterId] = useState("");
  const [details, setDetails] = useState<RosterDetails | null>(null);
  const [generation, setGeneration] = useState<GenerationResult | null>(null);
  const [selectedEmployee, setSelectedEmployee] = useState("ALL");
  const [allEmployees, setAllEmployees] = useState<
  { id: string; fullName: string; employeeCode: string; status: string }[]
>([]);

const [editingAssignmentId, setEditingAssignmentId] = useState("");
const [replacementEmployeeId, setReplacementEmployeeId] = useState("");

  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function loadRosters() {
    try {
      setPageLoading(true);
      setError("");

      const response = await fetch("/api/rosters");
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Failed to fetch rosters");
      }

      setRosters(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load rosters"
      );
    } finally {
      setPageLoading(false);
    }
  }

  useEffect(() => {
    const today = new Date();
    setMonth(today.getMonth() + 1);
    setYear(today.getFullYear());
    loadRosters();
  }, []);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setMessage("");
    setError("");

    try {
      const response = await fetch("/api/rosters", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          month,
          year,
          shiftStart,
          shiftEnd,
          breakMinutes,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Failed to create roster");
      }

      setMessage(result.message);
      await loadRosters();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Something went wrong"
      );
    } finally {
      setLoading(false);
    }
  }

  async function loadAllEmployees() {
    const response = await fetch("/api/employees");
    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.message || "Failed to load employees");
    }

    const employeeList = Array.isArray(result)
      ? result
      : Array.isArray(result.data)
        ? result.data
        : Array.isArray(result.employees)
          ? result.employees
          : [];

    setAllEmployees(
      employeeList.filter(
        (employee: { status?: string }) => employee.status === "ACTIVE"
      )
    );
  }

  async function viewRoster(rosterId: string) {
    setLoading(true);
    setError("");
    setMessage("");
    setGeneration(null);
    setDetails(null);
    setSelectedEmployee("ALL");
    setSelectedRosterId(rosterId);

    try {
      await loadAllEmployees();

      const response = await fetch(
        `/api/rosters?rosterId=${encodeURIComponent(rosterId)}`
      );
      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Failed to fetch roster details");
      }

      setDetails(result.data);
      setMessage("Roster details loaded successfully.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load roster details"
      );
    } finally {
      setLoading(false);
    }
  }

  async function replaceEmployee(assignmentId: string) {
    if (!replacementEmployeeId) {
      setError("Please select a replacement employee.");
      return;
    }

    setLoading(true);
    setError("");
    setMessage("");

    try {
      const response = await fetch("/api/rosters", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          assignmentId,
          employeeId: replacementEmployeeId,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Failed to replace employee");
      }

      setEditingAssignmentId("");
      setReplacementEmployeeId("");

      // Reload details so the updated employee appears in the roster.
      await viewRoster(selectedRosterId);
      setMessage(result.message || "Employee assignment updated successfully.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to replace employee"
      );
    } finally {
      setLoading(false);
    }
  }

  async function generateRoster(rosterId: string) {
    const confirmed = window.confirm(
      "Generate this roster automatically? Previous automatic assignments will be recalculated. Manual assignments will be preserved."
    );

    if (!confirmed) return;

    setLoading(true);
    setError("");
    setMessage("");
    setGeneration(null);

    try {
      const response = await fetch("/api/rosters/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rosterId }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Roster generation failed");
      }

      const report = result.data as GenerationResult;

      if (report.blocked) {
        throw new Error(
          "Roster generation was blocked. Check the conflicts returned by the API."
        );
      }

      setGeneration(report);
setMessage(result.message || "Roster generation completed.");

await loadRosters();
await viewRoster(rosterId);

// Restore generation report after loading roster details
setGeneration(report);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Roster generation failed"
      );
    } finally {
      setLoading(false);
    }
  }

  async function publishRoster(rosterId: string) {
    const confirmed = window.confirm(
      "Publish this roster? Once published, it will become read-only and cannot be edited or regenerated."
    );

    if (!confirmed) return;

    setLoading(true);
    setError("");
    setMessage("");

    try {
      const response = await fetch("/api/rosters", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rosterId }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Failed to publish roster");
      }

      setMessage(result.message || "Roster published successfully.");
      await loadRosters();

      if (selectedRosterId === rosterId) {
        await viewRoster(rosterId);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to publish roster"
      );
    } finally {
      setLoading(false);
    }
  }

  const employees = details
    ? Array.from(
        new Map(
          details.assignments.map((a) => [
            a.employee.id,
            a.employee,
          ])
        ).values()
      ).sort((a, b) => a.fullName.localeCompare(b.fullName))
    : [];

  const visibleAssignments = details
    ? details.assignments.filter(
        (a) =>
          selectedEmployee === "ALL" ||
          a.employee.id === selectedEmployee
      )
    : [];

  const employeeSummary = employees.map((employee) => ({
    ...employee,
    total: details!.assignments.filter(
      (a) => a.employee.id === employee.id
    ).length,
  }));

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="mx-auto max-w-7xl space-y-6">

        <div>
          <h1 className="text-3xl font-bold text-gray-900">
            Monthly Roster Management
          </h1>
          <p className="mt-2 text-gray-600">
            Create, generate and review monthly employee rosters.
          </p>
        </div>

        {/* Statistics */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-xl border bg-white p-5 shadow-sm">
            <p className="text-sm text-gray-500">Total Rosters</p>
            <h2 className="mt-2 text-3xl font-bold">{rosters.length}</h2>
          </div>

          <div className="rounded-xl border bg-white p-5 shadow-sm">
            <p className="text-sm text-gray-500">Draft Rosters</p>
            <h2 className="mt-2 text-3xl font-bold text-yellow-600">
              {rosters.filter((r) => r.status === "DRAFT").length}
            </h2>
          </div>

          <div className="rounded-xl border bg-white p-5 shadow-sm">
            <p className="text-sm text-gray-500">Published Rosters</p>
            <h2 className="mt-2 text-3xl font-bold text-green-600">
              {rosters.filter((r) => r.status === "PUBLISHED").length}
            </h2>
          </div>
        </div>

        {/* Create Roster */}
        <div className="rounded-xl border bg-white p-6 shadow-sm">
          <h2 className="mb-5 text-xl font-semibold">
            Create Monthly Roster
          </h2>

          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div>
                <label className="mb-2 block text-sm font-medium">
                  Select Month
                </label>
                <select
                  value={month}
                  onChange={(e) => setMonth(Number(e.target.value))}
                  required
                  className="w-full rounded-lg border bg-white px-4 py-3"
                >
                  {monthNames.map((name, index) => (
                    <option key={index} value={index + 1}>
                      {name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium">
                  Select Year
                </label>
                <input
                  type="number"
                  min="2020"
                  max="2100"
                  value={year}
                  onChange={(e) => setYear(Number(e.target.value))}
                  required
                  className="w-full rounded-lg border px-4 py-3"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium">
                  Shift Start Time
                </label>
                <input
                  type="time"
                  value={shiftStart}
                  onChange={(e) => setShiftStart(e.target.value)}
                  required
                  className="w-full rounded-lg border px-4 py-3"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium">
                  Shift End Time
                </label>
                <input
                  type="time"
                  value={shiftEnd}
                  onChange={(e) => setShiftEnd(e.target.value)}
                  required
                  className="w-full rounded-lg border px-4 py-3"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium">
                  Break Duration (Minutes)
                </label>
                <input
                  type="number"
                  min="0"
                  value={breakMinutes}
                  onChange={(e) => setBreakMinutes(Number(e.target.value))}
                  required
                  className="w-full rounded-lg border px-4 py-3"
                />
              </div>
            </div>

            <div className="rounded-lg border border-blue-100 bg-blue-50 p-4">
              <p className="font-medium text-blue-900">
                Fixed Shift Configuration
              </p>
              <p className="mt-1 text-sm text-blue-800">
                {shiftStart} – {shiftEnd} | {breakMinutes} minutes break
              </p>
            </div>

            <button
              type="submit"
              disabled={loading || !year || !month}
              className="rounded-lg bg-blue-600 px-6 py-3 font-medium text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {loading ? "Please wait..." : "Create Monthly Roster"}
            </button>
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

        {/* Existing Rosters */}
        <div className="overflow-hidden rounded-xl border bg-white shadow-sm">
          <div className="border-b p-6">
            <h2 className="text-xl font-semibold">Existing Monthly Rosters</h2>
            <p className="mt-1 text-sm text-gray-500">
              Generate a roster or open its detailed report.
            </p>
          </div>

          {pageLoading ? (
            <p className="p-8 text-center">Loading rosters...</p>
          ) : rosters.length === 0 ? (
            <p className="p-8 text-center text-gray-500">
              No monthly rosters found.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-gray-50 text-gray-600">
                  <tr>
                    <th className="px-5 py-4">Month</th>
                    <th className="px-5 py-4">Shift</th>
                    <th className="px-5 py-4">Break</th>
                    <th className="px-5 py-4">Assignments</th>
                    <th className="px-5 py-4">Status</th>
                    <th className="px-5 py-4">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {rosters.map((roster) => (
                    <tr key={roster.id} className="hover:bg-gray-50">
                      <td className="px-5 py-4 font-medium">
                        {monthNames[roster.month - 1]} {roster.year}
                      </td>
                      <td className="px-5 py-4">
                        {roster.shiftStart} – {roster.shiftEnd}
                      </td>
                      <td className="px-5 py-4">
                        {roster.breakMinutes} min
                      </td>
                      <td className="px-5 py-4">
                        {roster._count.assignments}
                      </td>
                      <td className="px-5 py-4">
                        <span
                          className={`rounded-full px-3 py-1 text-xs font-semibold ${
                            roster.status === "PUBLISHED"
                              ? "bg-green-50 text-green-700"
                              : "bg-yellow-50 text-yellow-700"
                          }`}
                        >
                          {roster.status}
                        </span>
                      </td>
                      <td className="px-5 py-4">
                        <div className="flex flex-wrap gap-2">
                          <button
                            onClick={() => viewRoster(roster.id)}
                            disabled={loading}
                            className="rounded-lg bg-gray-100 px-3 py-2 text-gray-800 hover:bg-gray-200 disabled:opacity-50"
                          >
                            View Details
                          </button>
                          {roster.status === "DRAFT" && (
                            <>
                              <button
                                onClick={() => generateRoster(roster.id)}
                                disabled={loading}
                                className="rounded-lg bg-blue-600 px-3 py-2 text-white hover:bg-blue-700 disabled:opacity-50"
                              >
                                Generate Roster
                              </button>
                              {roster.generatedAt && roster._count.assignments > 0 && (
                                <button
                                  onClick={() => publishRoster(roster.id)}
                                  disabled={loading}
                                  className="rounded-lg bg-green-600 px-3 py-2 text-white hover:bg-green-700 disabled:opacity-50"
                                >
                                  Publish Roster
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Roster Details */}
        {details && (
          <div className="space-y-6">
            <div className="rounded-xl border bg-white p-6 shadow-sm">
              <h2 className="text-xl font-semibold">
                {monthNames[details.month - 1]} {details.year} – Roster Details
              </h2>
              <p className="mt-2 text-sm text-gray-500">
                Shift: {details.shiftStart} – {details.shiftEnd}
                {" | "}Break: {details.breakMinutes} minutes
                {" | "}Total assignments: {details.assignments.length}
              </p>
            </div>

            {/* Employee Summary */}
            <div className="rounded-xl border bg-white p-6 shadow-sm">
              <h3 className="mb-4 text-lg font-semibold">
                Employee-wise Monthly Summary
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="p-3">Employee</th>
                      <th className="p-3">Employee Code</th>
                      <th className="p-3">Total Assignments</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {employeeSummary.map((employee) => (
                      <tr key={employee.id}>
                        <td className="p-3 font-medium">{employee.fullName}</td>
                        <td className="p-3">{employee.employeeCode}</td>
                        <td className="p-3">{employee.total}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Employee Calendar / Daily Assignments */}
            <div className="rounded-xl border bg-white p-6 shadow-sm">
              <h3 className="mb-4 text-lg font-semibold">
                Employee-wise Daily Calendar
              </h3>

              <div className="mb-4 max-w-sm">
                <label className="mb-2 block text-sm font-medium">
                  Filter Employee
                </label>
                <select
                  value={selectedEmployee}
                  onChange={(e) => setSelectedEmployee(e.target.value)}
                  className="w-full rounded-lg border bg-white px-4 py-3"
                >
                  <option value="ALL">All Employees</option>
                  {employees.map((employee) => (
                    <option key={employee.id} value={employee.id}>
                      {employee.fullName}
                    </option>
                  ))}
                </select>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="p-3">Date</th>
                      <th className="p-3">Employee</th>
                      <th className="p-3">Brand</th>
                      <th className="p-3">Process</th>
                      <th className="p-3">Assignment Type</th>
                      <th className="p-3">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {visibleAssignments.map((assignment) => (
                      <Fragment key={assignment.id}>
                        <tr>
                          <td className="whitespace-nowrap p-3">
                            {dateLabel(assignment.date)}
                          </td>
                          <td className="p-3">
                            <div className="font-medium">
                              {assignment.employee.fullName}
                            </div>
                            <div className="text-xs text-gray-500">
                              {assignment.employee.employeeCode}
                            </div>
                          </td>
                          <td className="p-3">{assignment.brand.name}</td>
                          <td className="p-3">{assignment.process.name}</td>
                          <td className="p-3">
                            {assignment.isManual ? "Manual" : "Automatic"}
                          </td>
                          <td className="p-3">
                            {!assignment.isManual && details.status === "DRAFT" ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingAssignmentId(assignment.id);
                                  setReplacementEmployeeId("");
                                  setError("");
                                }}
                                disabled={loading}
                                className="rounded-lg bg-amber-500 px-3 py-2 text-white hover:bg-amber-600 disabled:opacity-50"
                              >
                                Replace
                              </button>
                            ) : assignment.isManual ? (
                              <span className="text-xs text-gray-500">
                                Manually assigned
                              </span>
                            ) : (
                              <span className="text-xs text-gray-500">
                                Read only
                              </span>
                            )}
                          </td>
                        </tr>

                        {editingAssignmentId === assignment.id && (
                          <tr className="bg-blue-50">
                            <td colSpan={6} className="p-4">
                              <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                                <div className="flex-1">
                                  <label className="mb-2 block text-sm font-medium text-gray-700">
                                    Select replacement employee
                                  </label>
                                  <select
                                    value={replacementEmployeeId}
                                    onChange={(e) =>
                                      setReplacementEmployeeId(e.target.value)
                                    }
                                    className="w-full rounded-lg border bg-white px-4 py-3"
                                  >
                                    <option value="">Choose an employee</option>
                                    {allEmployees
                                      .filter(
                                        (employee) =>
                                          employee.id !== assignment.employee.id
                                      )
                                      .map((employee) => (
                                        <option key={employee.id} value={employee.id}>
                                          {employee.fullName} ({employee.employeeCode})
                                        </option>
                                      ))}
                                  </select>
                                  <p className="mt-1 text-xs text-gray-500">
                                    The system will validate process eligibility,
                                    weekly off, approved leave and availability.
                                  </p>
                                </div>

                                <div className="flex gap-2">
                                  <button
                                    type="button"
                                    onClick={() => replaceEmployee(assignment.id)}
                                    disabled={loading || !replacementEmployeeId}
                                    className="rounded-lg bg-blue-600 px-4 py-3 text-white hover:bg-blue-700 disabled:opacity-50"
                                  >
                                    {loading ? "Saving..." : "Confirm Replace"}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingAssignmentId("");
                                      setReplacementEmployeeId("");
                                    }}
                                    disabled={loading}
                                    className="rounded-lg bg-gray-200 px-4 py-3 text-gray-800 hover:bg-gray-300 disabled:opacity-50"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    ))}
                    {visibleAssignments.length === 0 && (
                      <tr>
                        <td colSpan={6} className="p-6 text-center text-gray-500">
                          No assignments found for this employee.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* Generation Coverage Report */}
        {generation && (
          <div className="space-y-6">
            <div className="rounded-xl border bg-white p-6 shadow-sm">
              <h2 className="text-xl font-semibold">
                Roster Generation Report
              </h2>

              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="rounded-lg bg-blue-50 p-4">
                  <p className="text-sm text-blue-700">Generated Assignments</p>
                  <p className="mt-2 text-2xl font-bold text-blue-900">
                    {generation.generatedAssignments}
                  </p>
                </div>
                <div className="rounded-lg bg-gray-100 p-4">
                  <p className="text-sm text-gray-700">Manual Assignments</p>
                  <p className="mt-2 text-2xl font-bold">
                    {generation.preservedManualAssignments}
                  </p>
                </div>
                <div className="rounded-lg bg-red-50 p-4">
                  <p className="text-sm text-red-700">Coverage Gaps</p>
                  <p className="mt-2 text-2xl font-bold text-red-700">
                    {generation.coverageGaps?.length || 0}
                  </p>
                </div>
              </div>
            </div>

            <div className="rounded-xl border bg-white p-6 shadow-sm">
              <h3 className="mb-4 text-lg font-semibold">
                Coverage Gap Report
              </h3>
              <p className="mb-4 text-sm text-gray-500">
                Dates and processes where required staffing was not fully met.
              </p>

              {generation.coverageGaps?.length ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-gray-50">
                      <tr>
                        <th className="p-3">Date</th>
                        <th className="p-3">Brand</th>
                        <th className="p-3">Process</th>
                        <th className="p-3">Required</th>
                        <th className="p-3">Assigned</th>
                        <th className="p-3">Missing</th>
                        <th className="p-3">Reason</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {generation.coverageGaps.map((gap, index) => (
                        <tr key={index}>
                          <td className="whitespace-nowrap p-3">
                            {dateLabel(gap.date)}
                          </td>
                          <td className="p-3">{gap.brand}</td>
                          <td className="p-3">{gap.process}</td>
                          <td className="p-3">{gap.required}</td>
                          <td className="p-3">{gap.assigned}</td>
                          <td className="p-3 font-semibold text-red-600">
                            {gap.missing}
                          </td>
                          <td className="p-3">{gap.reason}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="rounded-lg bg-green-50 p-4 text-green-700">
                  No coverage gaps reported.
                </p>
              )}
            </div>

            <div className="rounded-xl border bg-white p-6 shadow-sm">
              <h3 className="mb-4 text-lg font-semibold">
                Configuration Issues
              </h3>

              {generation.configurationIssues?.length ? (
                <div className="space-y-3">
                  {generation.configurationIssues.map((issue, index) => (
                    <div key={index} className="rounded-lg bg-yellow-50 p-4">
                      <p className="font-medium text-yellow-900">
                        {issue.date ? dateLabel(issue.date) : "Configuration"}
                        {issue.brand ? ` | ${issue.brand}` : ""}
                        {issue.process ? ` | ${issue.process}` : ""}
                      </p>
                      <p className="mt-1 text-sm text-yellow-800">
                        {issue.reason}
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="rounded-lg bg-green-50 p-4 text-green-700">
                  No configuration issues reported.
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
