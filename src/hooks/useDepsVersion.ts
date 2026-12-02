import { useRef } from "react";

function sameDeps(a: readonly unknown[], b: readonly unknown[]): boolean {
  return a.length === b.length && a.every((value, index) => Object.is(value, b[index]));
}

export function useDepsVersion(dependencies: readonly unknown[]): number {
  const state = useRef({ deps: dependencies, version: 0 });
  if (!sameDeps(state.current.deps, dependencies)) {
    state.current = { deps: dependencies, version: state.current.version + 1 };
  }
  return state.current.version;
}
