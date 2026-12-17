/** True for a fence whose info string names OpenUI (```openui, ```OpenUI title="x"). */
export function isOpenUiFence(info: string | undefined | null): boolean {
  return (info ?? "").trim().split(/\s+/)[0]?.toLowerCase() === "openui";
}
