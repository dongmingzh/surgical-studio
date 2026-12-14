export type Chapter = { id: string; name: string; start: number; end?: number | null; speed?: number; note?: string };
export type Clip = { hold?:number; group?:number; speed?: number; id: string; name: string; start: number; end: number };
export type AnnotationPoint = { x: number; y: number };
export type Annotation = { freeze?:number; id: string; text: string; subtitle?: string; start: number; end: number; x: number; y: number; targetX?: number; targetY?: number; size: number; font?: 'modern' | 'editorial'; style?: 'clean' | 'label' | 'lowerThird' | 'title' | 'anatomy' | 'outline' | 'region'; points?: AnnotationPoint[]; color?: 'coral' | 'teal' | 'amber'; opacity?: number };
export type Conference = { surgeon?:string; hospital?:string; department?:string; meeting?:string; cover?:number };
export type Project = { conference?:Conference; version: 1; exportSpeed?: number; title: string; videoPath: string; chapters: Chapter[]; clips: Clip[]; annotations: Annotation[]; selectedChapters: string[]; clipOrder?: string[]; renderedAnnotations?: boolean; videoMetadata?: Metadata };
export type Metadata = { fps?: number; name: string; duration: number; width: number; height: number; size: number; videoCodec: string; audioCodec: string | null; format: string };
export type VideoResult = { path: string; url: string; metadata: Metadata };
export type OpenResult = { project: Project; path?: string; metadata: Metadata | null; url: string | null };
export type Progress = { phase: string; percent: number };
export type RenderOptions = { conference?:Conference; intro?:boolean; title: string; chapters: Chapter[]; clips: Clip[]; annotations: Annotation[]; mode: 'quick' | 'precise'; speed: number; duration: number; fullVideo: boolean };
declare global { interface Window { studio: {
  openVideo(): Promise<VideoResult | null>; importDropped(file: File): Promise<VideoResult>; relinkVideo(): Promise<VideoResult | null>; makeProxy(): Promise<VideoResult>; probeVideo(): Promise<boolean>;
  openProject(): Promise<OpenResult | null>; saveProject(project: Project, path?: string | null): Promise<string | null>; autoSave(project: Project): Promise<boolean>; recover(): Promise<OpenResult | null>;
  exportVideo(options: RenderOptions): Promise<{ output: string; metadata: Metadata; chapters: Chapter[]; projectFile: string } | null>;
  exportBundle(options: RenderOptions): Promise<{ dir: string; pptx: string } | null>; exportBundleFromOutput(): Promise<{ dir: string; pptx: string } | null>; cancelJob(): Promise<boolean>; toggleFullscreen(): Promise<boolean>; exitFullscreen(): Promise<boolean>; onEscape(callback: () => void): () => void; reveal(path: string): Promise<void>; openFile(path: string): Promise<void>; confirmSwitch(): Promise<'save'|'discard'|'cancel'>; onProgress(callback: (p: Progress) => void): () => void; onVideoMetadata(callback: (result: { path: string; metadata: Metadata }) => void): () => void;
} } }
