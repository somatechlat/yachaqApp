import { create } from 'zustand';

/**
 * Which visible root the Files tab is locked to (product decision: the ONLY
 * browsable roots are the agent's working directory and one real project
 * folder — never the agent's internal `/a0` tree). Real values only:
 * `FilesProject.name` is the agent's own project directory name
 * (`POST /api/projects { action: 'list' }`) and `title` its real title, both
 * carried untouched from `src/api/agent.ts`'s `AgentProject`.
 */
export interface FilesProject {
  /** Real project directory name (`AgentProject.name`) — the folder under `usr/projects`. */
  name: string;
  /** Real project title (`AgentProject.title`), for the root label. */
  title: string;
}

interface FilesRootState {
  /** The project whose folder is the current Files root, or `null` for the agent's working directory. */
  project: FilesProject | null;
  /** Root the Files tab at one real project folder (from the Projects tab). */
  openProject: (project: FilesProject) => void;
  /** Back to the default root — the agent's working directory. */
  openWorkDir: () => void;
}

export const useFilesRootStore = create<FilesRootState>((set) => ({
  project: null,
  openProject: (project) => set({ project }),
  openWorkDir: () => set({ project: null }),
}));
