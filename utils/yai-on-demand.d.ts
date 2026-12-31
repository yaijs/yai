export type YaiOnDemandMode = 'once' | 'always';
export type YaiOnDemandStatus = 'ignored' | 'missing' | 'pending' | 'completed' | 'failed' | 'aborted';
export interface YaiOnDemandContext {element: Element; component: object | null; owner: object | null; trigger: Element | null; event: Event | null; action: string; signal: AbortSignal; mode: YaiOnDemandMode; metadata: Record<string, unknown>;}
export interface YaiOnDemandManifestEntry {
    namespace?: string;
    name: string;
    styles?: string | string[];
    exportName?: string;
    export?: string;
    options?: Record<string, unknown>;
    replace?: boolean;
    loader?: (context: YaiOnDemandContext) => Promise<Record<string, unknown> | Function> | Record<string, unknown> | Function;
}
export interface YaiOnDemandManifestOptions {
    replace?: boolean;
    strictExports?: boolean;
    loaders?: Record<string, (context: YaiOnDemandContext) => Promise<Record<string, unknown> | Function> | Record<string, unknown> | Function>;
}
export type YaiOnDemandResult = {status: 'ignored'; element: null; name: null; mode: null; reused: false} | {status: 'missing' | 'aborted'; element: Element; name: string; mode: YaiOnDemandMode; reused: boolean} | {status: 'failed'; element: Element; name: string; mode: YaiOnDemandMode; reused: boolean; reason: {name: string; message: string}} | {status: 'completed'; element: Element; name: string; mode: YaiOnDemandMode; reused: boolean; value?: unknown};
export declare class YaiOnDemand {
    static register(name: string, callback: (context: YaiOnDemandContext) => unknown, options?: {replace?: boolean}): Function;
    static registerManifest(entries: YaiOnDemandManifestEntry[], options?: YaiOnDemandManifestOptions): string[];
    static unregister(name: string, callback: Function): boolean;
    static has(name: string): boolean;
    static run(element: Element | unknown, context?: Partial<YaiOnDemandContext>): Promise<YaiOnDemandResult>;
    static cancel(element: Element | unknown): boolean;
    static cancelOwner(owner: object | unknown): number;
    static getState(element: Element | unknown): 'idle' | 'pending' | 'completed' | 'failed' | 'aborted';
}
export default YaiOnDemand;
