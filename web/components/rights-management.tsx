
"use client";

import { useEffect, useState } from "react";
import {
  getUserSelection,
  updateRightSelection,
} from "@/lib/rights-selection.mjs";

type Right = { id: string; code: string; label: string; assigned: boolean };
type Module = {
  id: string;
  code: string;
  name: string;
  moduleAccessAssigned: boolean;
  rights: Right[];
};
type LoadState =
  | { userId: string; status: "loading" }
  | { userId: string; status: "error"; message: string }
  | { userId: string; status: "ready"; modules: Module[] };
type SelectionState = { userId: string; ids: Set<string> };

function isRightsResponse(value: unknown): value is { modules: Module[] } {
  if (
    typeof value !== "object" ||
    value === null ||
    !("modules" in value) ||
    !Array.isArray(value.modules)
  ) return false;

  return value.modules.every((module: unknown) => {
    if (
      typeof module !== "object" ||
      module === null ||
      !("id" in module) ||
      typeof module.id !== "string" ||
      !("code" in module) ||
      typeof module.code !== "string" ||
      !("name" in module) ||
      typeof module.name !== "string" ||
      !("moduleAccessAssigned" in module) ||
      typeof module.moduleAccessAssigned !== "boolean" ||
      !("rights" in module) ||
      !Array.isArray(module.rights)
    ) return false;

    return module.rights.every((right: unknown) =>
      typeof right === "object" &&
      right !== null &&
      "id" in right &&
      typeof right.id === "string" &&
      "code" in right &&
      typeof right.code === "string" &&
      "label" in right &&
      typeof right.label === "string" &&
      "assigned" in right &&
      typeof right.assigned === "boolean"
    );
  });
}

function isSaveResponse(
  value: unknown
): value is { ok: true; changedCount: number } {
  return (
    typeof value === "object" &&
    value !== null &&
    "ok" in value &&
    value.ok === true &&
    "changedCount" in value &&
    typeof value.changedCount === "number" &&
    Number.isSafeInteger(value.changedCount) &&
    value.changedCount >= 0
  );
}

function getErrorMessage(value: unknown): string {
  if (
    typeof value === "object" &&
    value !== null &&
    "error" in value &&
    typeof value.error === "string"
  ) {
    return value.error;
  }

  return "Unable to save permissions. Please try again.";
}

type RightsManagementProps = {
  userId: string;
  email: string;
  role: string;
  readOnly?: boolean;
  implicitAdmin?: boolean;
  onCancel: () => void;
};

export function RightsManagement(props: RightsManagementProps) {
  return <RightsManagementForUser key={props.userId} {...props} />;
}

function RightsManagementForUser({
  userId,
  email,
  role,
  readOnly = false,
  implicitAdmin = false,
  onCancel,
}: RightsManagementProps) {
  const [loadState, setLoadState] = useState<LoadState>({
    userId: "",
    status: "loading",
  });

  const [selectionState, setSelectionState] =
    useState<SelectionState | null>(null);
  const [moduleSelectionState, setModuleSelectionState] =
    useState<SelectionState | null>(null);

  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState("");
  const [saveMessageSuccess, setSaveMessageSuccess] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function load() {
      try {
        const response = await fetch(
          `/api/admin/users/${encodeURIComponent(userId)}/rights`,
          {
            cache: "no-store",
            signal: controller.signal,
          }
        );

        if (!active || controller.signal.aborted) return;

        const result: unknown = await response.json();

        if (!active || controller.signal.aborted) return;

        if (!response.ok) {
          setLoadState({
            userId,
            status: "error",
            message: getErrorMessage(result),
          });
          return;
        }

        if (!isRightsResponse(result)) {
          setLoadState({
            userId,
            status: "error",
            message: "The permissions response was invalid. Please try again.",
          });
          return;
        }

        setLoadState({
          userId,
          status: "ready",
          modules: result.modules,
        });

        setSelectionState({
          userId,
          ids: new Set(
            result.modules.flatMap((module) =>
              module.rights
                .filter((right) => right.assigned)
                .map((right) => right.id)
            )
          ),
        });
        setModuleSelectionState({
          userId,
          ids: new Set(
            result.modules
              .filter((module) => module.moduleAccessAssigned)
              .map((module) => module.id)
          ),
        });
      } catch {
        if (active && !controller.signal.aborted) {
          setLoadState({
            userId,
            status: "error",
            message: "Unable to load permissions. Please check your connection.",
          });
        }
      }
    }

    void load();

    return () => {
      active = false;
      controller.abort();
    };
  }, [userId]);

  const currentLoad =
    loadState.userId === userId ? loadState : null;

  const modules =
    currentLoad?.status === "ready"
      ? currentLoad.modules
      : null;

  const assigned = new Set(
    modules?.flatMap((module) =>
      module.rights
        .filter((right) => right.assigned)
        .map((right) => right.id)
    ) ?? []
  );

  const selected = getUserSelection(
    selectionState,
    userId,
    assigned
  );

  const assignedModuleIds = new Set(
    modules
      ?.filter((module) => module.moduleAccessAssigned)
      .map((module) => module.id) ?? []
  );
  const selectedModules = getUserSelection(
    moduleSelectionState,
    userId,
    assignedModuleIds
  );

  const allRightIds =
    modules?.flatMap((module) =>
      module.rights.map((right) => right.id)
    ) ?? [];

  const selectedCount = selected.size;

  const hasDraftChanges =
    selected.size !== assigned.size ||
    [...selected].some((rightId) => !assigned.has(rightId)) ||
    selectedModules.size !== assignedModuleIds.size ||
    [...selectedModules].some((moduleId) => !assignedModuleIds.has(moduleId));

  function setSelectedRights(
    rightIds: string[],
    checked: boolean
  ) {
    setSaveMessage("");
    setSaveMessageSuccess(false);

    setSelectionState((current) => ({
      userId,
      ids: updateRightSelection(
        getUserSelection(current, userId, assigned),
        rightIds,
        checked
      ),
    }));
  }

  function setSelectedModules(moduleIds: string[], checked: boolean) {
    setSaveMessage("");
    setSaveMessageSuccess(false);

    setModuleSelectionState((current) => ({
      userId,
      ids: updateRightSelection(
        getUserSelection(current, userId, assignedModuleIds),
        moduleIds,
        checked
      ),
    }));
  }

  async function saveRights() {
    if (readOnly || !hasDraftChanges || saving) return;

    setSaving(true);
    setSaveMessage("");
    setSaveMessageSuccess(false);

    const rightIds = [...selected];
    const moduleIds = role === "User" ? [...selectedModules] : [];

    try {
      const response = await fetch(
        `/api/admin/users/${encodeURIComponent(userId)}/rights`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ rightIds, moduleIds }),
        }
      );

      const result: unknown = await response.json();

      if (!response.ok) {
        setSaveMessage(getErrorMessage(result));
        return;
      }

      if (!isSaveResponse(result)) {
        setSaveMessage(
          "The server returned an invalid response. Please reload the permissions."
        );
        return;
      }

      const savedIds = new Set(rightIds);
      const savedModuleIds = new Set(moduleIds);

      setLoadState((current) => {
        if (current.userId !== userId || current.status !== "ready") {
          return current;
        }

        return {
          ...current,
          modules: current.modules.map((module) => ({
            ...module,
            moduleAccessAssigned:
              role === "User" ? savedModuleIds.has(module.id) : true,
            rights: module.rights.map((right) => ({
              ...right,
              assigned: savedIds.has(right.id),
            })),
          })),
        };
      });

      setSelectionState(null);
      setModuleSelectionState(null);

      setSaveMessage(
        `Permissions saved successfully. ${result.changedCount} assignment(s) updated.`
      );
      setSaveMessageSuccess(true);
    } catch {
      setSaveMessage(
        "Unable to save permissions. Please check your connection and try again."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="um-rights-content">
      <p className="sub um-rights-user">{role} &middot; {email}</p>

      {currentLoad?.status === "error" ? (
        <p className="msg" role="alert">
          {currentLoad.message}
        </p>
      ) : !modules ? (
        <p role="status">Loading permissions...</p>
      ) : modules.length === 0 ? (
        <p className="sub">
          No active modules are available.
        </p>
      ) : (
        <>
        <div className="um-rights-summary">
          <strong role="status">
            {selectedCount} of {allRightIds.length} action rights selected;{" "}
            {selectedModules.size} module access grant(s) selected.
          </strong>
          {!readOnly && <div className="um-rights-controls">
            <button className="ghost sm" disabled={saving} onClick={() => setSelectedRights(allRightIds, true)} type="button">Select all actions</button>
            <button className="ghost sm" disabled={saving} onClick={() => setSelectedRights(allRightIds, false)} type="button">Clear all actions</button>
          </div>}
        </div>
        <p className="sub um-rights-description">
          {readOnly
            ? "Superadmin rights are granted implicitly and cannot be edited."
            : implicitAdmin
            ? "Admins have all active module and action access implicitly. Action selections manage explicit grants, not current effective access."
            : "Module access permits viewing and searching. Each action right is independent; an assigned action right also exposes its module."}
        </p>
        <div className="um-rights-grid">
        {modules.map((module) => {
          return (
            <fieldset
              className="um-rights-module"
              key={module.id}
              disabled={saving || readOnly}
            >
              <legend className="sr-only">{module.name}</legend>
              <div className="um-rights-module-heading">
                <label>
                  <input
                    aria-label={`${module.name} module access`}
                    type="checkbox"
                    checked={selectedModules.has(module.id)}
                    disabled={readOnly || role !== "User"}
                    onChange={(event) =>
                      setSelectedModules(
                        [module.id],
                        event.target.checked
                      )
                    }
                  />
                  {module.name} module access
                </label>
                {!readOnly && <div className="um-rights-controls">
                  <button
                    aria-label={`Select all ${module.name} rights`}
                    className="ghost sm"
                    disabled={module.rights.length === 0}
                    onClick={() => setSelectedRights(module.rights.map((right) => right.id), true)}
                    type="button"
                  >
                    All
                  </button>
                  <button
                    aria-label={`Clear all ${module.name} rights`}
                    className="ghost sm"
                    disabled={module.rights.length === 0}
                    onClick={() => setSelectedRights(module.rights.map((right) => right.id), false)}
                    type="button"
                  >
                    None
                  </button>
                </div>}
              </div>

              <div className="um-rights-list">
                {module.rights.map((right) => (
                  <label key={right.id}>
                    <input
                      type="checkbox"
                      checked={selected.has(right.id)}
                      onChange={(event) =>
                        setSelectedRights(
                          [right.id],
                          event.target.checked
                        )
                      }
                    />
                    {right.label}
                  </label>
                ))}
              </div>
            </fieldset>
          );
        })}
        </div>
        </>
      )}

      {modules && (
        <>
          {!readOnly && <p className="sr-only" role="status">
            {hasDraftChanges
              ? "Draft selection changed. It has not been saved."
              : "Showing the user's currently assigned rights."}
          </p>}

          {saveMessage && (
            <p
              className={saveMessageSuccess ? "msg ok" : "msg"}
              role="status"
              aria-live="polite"
            >
              {saveMessage}
            </p>
          )}

          <div className="um-rights-actions">
          {!readOnly && <button
            className="pri"
            disabled={!hasDraftChanges || saving}
            onClick={saveRights}
            type="button"
          >
            {saving ? "Saving..." : "Save rights"}
          </button>}
          <button className="ghost" disabled={saving} onClick={onCancel} type="button">Cancel</button>
          </div>
        </>
      )}
    </div>
  );
}
