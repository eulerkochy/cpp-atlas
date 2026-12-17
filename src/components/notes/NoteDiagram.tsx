import {
  RemoteGraderArchitectureDiagram,
  RemoteGraderSandboxDiagram,
} from "@/components/notes/RemoteGraderDiagrams";

export function NoteDiagram({ id }: { id: string }) {
  if (id === "remote-grader-architecture") {
    return <RemoteGraderArchitectureDiagram />;
  }
  if (id === "remote-grader-sandbox") {
    return <RemoteGraderSandboxDiagram />;
  }
  return null;
}
