/// <reference types="vite/client" />

declare const __STUDY_VIDEO_PATHS__: Record<string, string>;

interface ImportMetaEnv {
  readonly VITE_API_URL?: string;
}
