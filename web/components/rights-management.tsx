"use client";

import { useEffect, useState } from "react";
import {
  getModuleSelectionState,
  getUserSelection,
  updateRightSelection,
} from "@/lib/rights-selection.mjs";

type Right = { id: string; code: string; label: string; assigned: boolean };
type Module = { id: string; code: string; name: string; rights: Right[] };
type LoadState =
  | { userId: string; status: "loading" }
  | { userId: string; status: "error"; message: string }
  | { userId: string; status: "ready"; modules: Module[] };
type SelectionState = { userId: string; ids: Set<string> };

function isRightsResponse(value: unknown): value is { modules: Module[] } {
  if (typeof value !== "object" || value === null || !("modules" in value) ||
      !Array.isArray(value.modules)) return false;
  return value.modules.every((module: unknown) => {
    if (typeof module !== "object" || module === null ||
        !("id" in module) || typeof module.id !== "string" ||
        !("code" in module) || typeof module.code !== "string" ||
        !("name" in module) || typeof module.name !== "string" ||
        !("rights" in module) || !Array.isArray(module.rights)) return false;
    return module.rights.every((right: unknown) =>
      typeof right === "object" && right !== null &&
      "id" in right && typeof right.id === "string" &&
      "code" in right && typeof right.code === "string" &&
      "label" in right && typeof right.label === "string" &&
      "assigned" in right && typeof right.assigned === "boolean"
    );
  });
}

type RightsManagementProps = { userId: string; name: string; canEdit: boolean };

export function RightsManagement(props: RightsManagementProps) {
  return <RightsManagementForUser key={props.userId} {...props} />;
}

function RightsManagementForUser({ userId, name, canEdit }: RightsManagementProps) {
  const [loadState, setLoadState] = useState<LoadState>({
    userId: "",
    status: "loading",
  });
  const [selectionState, setSelectionState] = useState<SelectionState | null>(null);
  const [saveError, setSaveError] = useState("");
  const [saveNotice, setSaveNotice] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    async function load() {
      try {
        const response = await fetch(`/api/admin/users/${encodeURIComponent(userId)}/rights`, {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!active || controller.signal.aborted) return;
        const result: unknown = await response.json();
        if (!active || controller.signal.aborted) return;
        if (!response.ok) {
          setLoadState({
            userId,
            status: "error",
            message: typeof result === "object" && result !== null && "error" in result &&
              typeof result.error === "string" ? result.error : "Unable to load permissions.",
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
        setLoadState({ userId, status: "ready", modules: result.modules });
        setSelectionState({
          userId,
          ids: new Set(result.modules.flatMap((module) =>
            module.rights.filter((right) => right.assigned).map((right) => right.id)
          )),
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

  const currentLoad = loadState.userId === userId ? loadState : null;
  const modules = currentLoad?.status === "ready" ? currentLoad.modules : null;
  const assigned = new Set<string>(
    modules?.flatMap((module) =>
      module.rights.filter((right) => right.assigned).map((right) => right.id)
    ) ?? []
  );
  const selected: Set<string> = getUserSelection(selectionState, userId, assigned);
  const allRightIds = modules?.flatMap((module) => module.rights.map((right) => right.id)) ?? [];
  const assignedCount = assigned.size;
  const selectedCount = selected.size;
  const hasDraftChanges = selected.size !== assigned.size ||
    [...selected].some((rightId) => !assigned.has(rightId));

  function setSelectedRights(rightIds: string[], checked: boolean) {
    if (!canEdit) return;
    setSelectionState((current) => ({
      userId,
      ids: updateRightSelection(
        getUserSelection(current, userId, assigned),
        rightIds,
        checked
      ),
    }));
  }

  async function saveSelectedRights() {
    if (!canEdit || !hasDraftChanges || saving) return;
    setSaving(true);
    setSaveError("");
    setSaveNotice("");
    try {
      const response = await fetch(`/api/admin/users/${encodeURIComponent(userId)}/rights`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rightIds: [...selected] }),
      });
      const result: unknown = await response.json();
      if (!response.ok) {
        setSaveError(
          typeof result === "object" && result !== null && "error" in result &&
            typeof result.error === "string"
            ? result.error
            : "Unable to save permissions. Please try again."
        );
        return;
      }

      const selectedIds = new Set(selected);
      setLoadState((current) => current.status === "ready" && current.userId === userId
        ? {
            ...current,
            modules: current.modules.map((module) => ({
              ...module,
              rights: module.rights.map((right) => ({
                ...right,
                assigned: selectedIds.has(right.id),
              })),
            })),
          }
        : current);
      setSelectionState({ userId, ids: selectedIds });
      setSaveNotice("Rights updated.");
    } catch {
      setSaveError("Unable to save permissions. Please check your connection and try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="um-rights-content">
      <p>Permissions for <strong>{name}</strong>.</p>
      <p className="sub">
        {canEdit
          ? "Only active Superadmins may change rights for eligible Admin and User accounts."
          : "Rights are read-only. Only active Superadmins may change rights for eligible Admin and User accounts."}
      </p>
      {saveError && <p className="msg" role="alert">{saveError}</p>}
      {saveNotice && <p className="um-notice" role="status">{saveNotice}</p>}
      {currentLoad?.status === "error" ? (
        <p className="msg" role="alert">{currentLoad.message}</p>
      ) : !modules ? (
        <p role="status">Loading permissions...</p>
      ) : modules.length === 0 || allRightIds.length === 0 ? (
        <p className="sub">No active modules or rights are available.</p>
      ) : modules.map((module) => {
        const moduleSelection = getModuleSelectionState(
          module.rights.map((right) => right.id),
          selected
        );
        return (
          <fieldset className="um-rights-module" key={module.id}>
            <legend>{module.name}</legend>
            <div className="um-rights-controls">
              <label>
                <input
                  type="checkbox"
                  checked={moduleSelection.checked}
                  disabled={!canEdit || module.rights.length === 0}
                  ref={(element) => { if (element) element.indeterminate = moduleSelection.indeterminate; }}
                  onChange={(event) => setSelectedRights(
                    module.rights.map((right) => right.id),
                    event.target.checked
                  )}
                />
                Select {module.name}
              </label>
              <button
                className="ghost sm"
                disabled={!canEdit || module.rights.length === 0}
                onClick={() => setSelectedRights(module.rights.map((right) => right.id), true)}
                type="button"
              >
                All
              </button>
              <button
                className="ghost sm"
                disabled={!canEdit || module.rights.length === 0}
                onClick={() => setSelectedRights(module.rights.map((right) => right.id), false)}
                type="button"
              >
                None
              </button>
            </div>
            <div className="um-rights-list">
              {module.rights.map((right) => (
                <label key={right.id}>
                  <input
                    type="checkbox"
                    checked={selected.has(right.id)}
                    disabled={!canEdit}
                    onChange={(event) => setSelectedRights([right.id], event.target.checked)}
                  />
                  {right.label}
                </label>
              ))}
            </div>
          </fieldset>
        );
      })}
      {modules && allRightIds.length > 0 && (
        <>
          <div className="um-rights-controls">
            <span role="status">
              {selectedCount} of {allRightIds.length} selected | {assignedCount} currently assigned
            </span>
            <button
              className="ghost sm"
              disabled={!canEdit}
              onClick={() => setSelectedRights(allRightIds, true)}
              type="button"
            >
              All rights
            </button>
            <button
              className="ghost sm"
              disabled={!canEdit}
              onClick={() => setSelectedRights(allRightIds, false)}
              type="button"
            >
              No rights
            </button>
          </div>
          <p className="sub" role="status">
            {hasDraftChanges
              ? "Draft selection changed. Save to apply it."
              : "Showing the user's currently assigned rights."}
          </p>
          <button
            className="pri"
            disabled={!canEdit || !hasDraftChanges || saving}
            onClick={() => void saveSelectedRights()}
            type="button"
          >
            {saving ? "Saving..." : "Save rights"}
          </button>
        </>
      )}
    </div>
  );
}
