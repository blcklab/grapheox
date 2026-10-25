/** Portable public contracts. This module intentionally requires no DOM lib. */
export type Scalar = number | string | boolean | null;
export type Row = Readonly<Record<string, Scalar>>;
export type FieldName<T extends object> = Extract<keyof T, string>;
export type JsonValue = string | number | boolean | null | readonly JsonValue[] | { readonly [key: string]: JsonValue };
export type JsonRecord = Readonly<Record<string, JsonValue>>;
export type NumericColumn = Float32Array | Float64Array | Int8Array | Uint8Array | Int16Array | Uint16Array | Int32Array | Uint32Array;
export type Column = readonly Scalar[] | NumericColumn;
export type DataInput<T extends object = Row> = readonly T[] | Readonly<{
  kind: 'columns'; columns: Readonly<Record<string, Column>>; length: number;
}>;

export type ScatterSymbol = 'circle' | 'square' | 'diamond' | 'triangle' | 'cross';
export type HeatColorScale = Readonly<{
  palette?: 'viridis' | 'magma' | 'blue' | 'diverging' | 'gray' | readonly string[];
  domain?: readonly [number, number];
  center?: number;
  missingColor?: string;
}>;
export type StepPosition = 'before' | 'after' | 'middle';
export type ScaleSpec =
  | Readonly<{ type: 'linear'; domain?: readonly [number, number]; nice?: boolean }>
  | Readonly<{ type: 'log'; base?: number; domain?: readonly [number, number] }>
  | Readonly<{ type: 'symlog'; constant?: number; domain?: readonly [number, number] }>
  | Readonly<{ type: 'time'; domain?: readonly [number, number]; timeZone?: string }>
  | Readonly<{ type: 'band'; domain?: readonly string[]; padding?: number }>
  | Readonly<{ type: `plugin:${string}`; options?: JsonRecord }>;
export type AxisSpec = Readonly<{ scale: ScaleSpec; title?: string; unit?: string; formatId?: string }>;
export type MarkSpec<T extends object = Row> = (
  | Readonly<{ id: string; type: 'line' | 'bar' | 'area'; dataId?: string; label?: string; color?: string; x: FieldName<T>; y: FieldName<T> }>
  | Readonly<{ id: string; type: 'spline' | 'step-line'; dataId?: string; label?: string; color?: string; x: FieldName<T>; y: FieldName<T>; stepPosition?: StepPosition }>
  | Readonly<{ id: string; type: 'bubble'; dataId?: string; label?: string; color?: string; x: FieldName<T>; y: FieldName<T>; size: FieldName<T>; minRadius?: number; maxRadius?: number; symbol?: ScatterSymbol }>
  | Readonly<{ id: string; type: 'stacked-area'; dataId?: string; label?: string; color?: string; x: FieldName<T>; series: readonly FieldName<T>[] }>
  | Readonly<{ id: string; type: 'scatter'; dataId?: string; label?: string; color?: string; x: FieldName<T>; y: FieldName<T>; radius?: number; symbol?: ScatterSymbol }>
  | Readonly<{ id: string; type: 'grouped-bar' | 'stacked-bar' | 'stacked-100-bar'; dataId?: string; label?: string; color?: string; x: FieldName<T>; series: readonly FieldName<T>[]; orientation?: 'vertical' | 'horizontal'; gap?: number }>
  | Readonly<{ id: string; type: 'diverging-bar'; dataId?: string; label?: string; color?: string; x: FieldName<T>; y?: FieldName<T>; series?: readonly FieldName<T>[]; orientation?: 'vertical' | 'horizontal'; gap?: number }>
  | Readonly<{ id: string; type: 'horizontal-bar' | 'waterfall'; dataId?: string; label?: string; color?: string; x: FieldName<T>; y: FieldName<T>; total?: FieldName<T>; gap?: number }>
  | Readonly<{ id: string; type: 'band'; dataId?: string; label?: string; color?: string; x: FieldName<T>; y0: FieldName<T>; y1: FieldName<T> }>
  | Readonly<{ id: string; type: 'errorbar'; dataId?: string; label?: string; color?: string; x: FieldName<T>; y: FieldName<T>; low: FieldName<T>; high: FieldName<T> }>
  | Readonly<{ id: string; type: 'boxplot'; dataId?: string; label?: string; color?: string; x: FieldName<T>; q1: FieldName<T>; median: FieldName<T>; q3: FieldName<T>; whiskerLow: FieldName<T>; whiskerHigh: FieldName<T> }>
  | Readonly<{ id: string; type: 'pie' | 'donut'; dataId?: string; label?: string;
    category: FieldName<T>; value: FieldName<T>; innerRadius?: number;
    padAngle?: number; startAngle?: number; clockwise?: boolean; showTotal?: boolean }>
  | Readonly<{ id: string; type: 'radar' | 'polar-area' | 'radial-bar'; dataId?: string; label?: string; color?: string;
    category: FieldName<T>; value: FieldName<T>; maxValue?: number; innerRadius?: number;
    padAngle?: number; startAngle?: number; clockwise?: boolean; showGrid?: boolean }>
  | Readonly<{ id: string; type: 'candlestick' | 'ohlc'; dataId?: string; label?: string; x: FieldName<T>; open: FieldName<T>; high: FieldName<T>; low: FieldName<T>; close: FieldName<T>; upColor?: string; downColor?: string; flatColor?: string }>
  | Readonly<{ id: string; type: 'volume'; dataId?: string; label?: string; x: FieldName<T>; volume: FieldName<T>; upColor?: string; downColor?: string; flatColor?: string; open?: FieldName<T>; close?: FieldName<T> }>
  | Readonly<{ id: string; type: 'heatmap' | 'matrix'; dataId?: string; label?: string; x: FieldName<T>; y: FieldName<T>; value: FieldName<T>; colors?: HeatColorScale; cellGap?: number; showColorLegend?: boolean }>
  | Readonly<{ id: string; type: 'violin' | 'beeswarm'; dataId?: string; label?: string; color?: string; x: FieldName<T>; y: FieldName<T>; bandwidth?: number; resolution?: number; radius?: number }>
  | Readonly<{ id: string; type: 'ridgeline'; dataId?: string; label?: string; color?: string; group: FieldName<T>; value: FieldName<T>; bandwidth?: number; resolution?: number; overlap?: number }>
  | Readonly<{ id: string; type: 'density' | 'ecdf' | 'qq'; dataId?: string; label?: string; color?: string; value: FieldName<T>; bandwidth?: number; resolution?: number }>
  | Readonly<{ id: string; type: 'treemap' | 'tree'; dataId?: string; label?: string; idField: FieldName<T>; parent: FieldName<T>; value?: FieldName<T> }>
  | Readonly<{ id: string; type: 'sankey'; dataId?: string; label?: string; source: FieldName<T>; target: FieldName<T>; value: FieldName<T> }>
  | Readonly<{ id: string; type: 'timeline'; dataId?: string; label?: string; lane: FieldName<T>; start: FieldName<T>; end: FieldName<T>; itemLabel?: FieldName<T> }>
  | Readonly<{ id: string; type: 'radial-faceted-bar'; dataId?: string; label?: string; group: FieldName<T>; category: FieldName<T>; value: FieldName<T>; series?: FieldName<T>; low?: FieldName<T>; high?: FieldName<T>; maxValue?: number; scaleMode?: 'independent' | 'shared'; colorBy?: 'group' | 'category' | 'series'; innerRadius?: number; gapAngle?: number; startAngle?: number; showGrid?: boolean; centerLabel?: string; valueUnit?: string; showCategoryLabels?: boolean | 'auto' }>
  | Readonly<{ id: string; type: 'radial-area'; dataId?: string; label?: string; color?: string;
    angle: FieldName<T>; value: FieldName<T>; maxValue?: number; startAngle?: number;
    clockwise?: boolean; showGrid?: boolean; closeLoop?: boolean }>
  | Readonly<{ id: string; type: `plugin:${string}`; dataId?: string; label?: string; options?: JsonRecord }> ) & Readonly<{yAxis?:'left'|'right'}>;
export interface ChartSpec<T extends object = Row> {
  /** Sequential, scoped data-view transforms applied before layout. */
  readonly transforms?: readonly Readonly<{type: `plugin:${string}`; dataId?: string; options?: JsonRecord}>[];
  readonly layers: readonly MarkSpec<T>[];
  /** Optional second independent numeric Y axis. Only Cartesian marks can bind to it. */
  readonly axes?: Readonly<{ x?: AxisSpec; y?: AxisSpec; yRight?: AxisSpec }>;
  readonly theme?: string;
  /** Built-in legend, hidden legend, or an explicit publication-style legend. */
  readonly legend?: boolean | import('../scientific/legends.js').PublicationLegend;
  /** JSON-safe reference lines, arrows, statistical labels and equations. */
  readonly annotations?: readonly import('../scientific/annotations.js').ScientificAnnotation[];
  readonly interactions?: Readonly<{ zoom?: boolean; pan?: boolean; crosshair?: boolean }>;
  readonly pluginInteractions?: readonly Readonly<{ type: `plugin:${string}`; options?: JsonRecord }>[];
}
export type SimpleChartSpec<T extends object> = Readonly<{
  type:'radial-faceted-bar'; group:FieldName<T>; category:FieldName<T>; value:FieldName<T>; series?:FieldName<T>; low?:FieldName<T>; high?:FieldName<T>; maxValue?:number; scaleMode?:'independent'|'shared'; colorBy?:'group'|'category'|'series'; innerRadius?:number; gapAngle?:number; startAngle?:number; showGrid?:boolean; centerLabel?:string; valueUnit?:string; showCategoryLabels?:boolean|'auto'; theme?:string;axes?:never;
}> | Readonly<{
  type:'treemap' | 'tree'; idField?:FieldName<T>; parent?:FieldName<T>; value?:FieldName<T>; theme?:string;axes?:never;
}> | Readonly<{
  type:'sankey'; source?:FieldName<T>; target?:FieldName<T>; value?:FieldName<T>; theme?:string;axes?:never;
}> | Readonly<{
  type:'timeline'; lane?:FieldName<T>; start?:FieldName<T>; end?:FieldName<T>; itemLabel?:FieldName<T>; theme?:string;axes?:never;
}> | Readonly<{
  type:'violin'|'beeswarm'; x:FieldName<T>; y:FieldName<T>; bandwidth?:number; resolution?:number; radius?:number; theme?:string; axes?:ChartSpec<T>['axes'];
}> | Readonly<{
  type:'ridgeline'; group:FieldName<T>; value:FieldName<T>; bandwidth?:number; resolution?:number; overlap?:number; theme?:string; axes?:ChartSpec<T>['axes'];
}> | Readonly<{
  type:'density'|'ecdf'|'qq'; value:FieldName<T>; bandwidth?:number; resolution?:number; theme?:string; axes?:ChartSpec<T>['axes'];
}> | Readonly<{
  type:'line' | 'spline' | 'step-line'; x:FieldName<T>; series:readonly FieldName<T>[];
  stepPosition?:StepPosition; theme?:string;axes?:ChartSpec<T>['axes'];
}> | Readonly<{
  type:'candlestick' | 'ohlc'; x?:FieldName<T>; open?:FieldName<T>; high?:FieldName<T>; low?:FieldName<T>; close?:FieldName<T>; upColor?:string; downColor?:string; flatColor?:string; theme?:string; axes?:ChartSpec<T>['axes'];
}> | Readonly<{
  type:'volume'; x?:FieldName<T>; volume?:FieldName<T>; open?:FieldName<T>; close?:FieldName<T>; upColor?:string; downColor?:string; flatColor?:string; theme?:string; axes?:ChartSpec<T>['axes'];
}> | Readonly<{
  type:'heatmap' | 'matrix'; x?:FieldName<T>; y?:FieldName<T>; value?:FieldName<T>; colors?:HeatColorScale; cellGap?:number; showColorLegend?:boolean; theme?:string; axes?: ChartSpec<T>['axes'];
}> | Readonly<{
  type: 'line' | 'bar' | 'area' | 'horizontal-bar' | 'waterfall'; x: FieldName<T>; y: FieldName<T>; total?: FieldName<T>;
  theme?: string; axes?: ChartSpec<T>['axes'];
}> | Readonly<{
  type:'scatter'; x:FieldName<T>; y:FieldName<T>; symbol?:ScatterSymbol; radius?:number;
  theme?:string;axes?:ChartSpec<T>['axes'];
}> | Readonly<{
  type:'spline'; x:FieldName<T>; y:FieldName<T>;theme?:string;axes?:ChartSpec<T>['axes'];
}> | Readonly<{
  type:'step-line'; x:FieldName<T>; y:FieldName<T>;stepPosition?:StepPosition;theme?:string;axes?:ChartSpec<T>['axes'];
}> | Readonly<{
  type: 'grouped-bar' | 'stacked-bar' | 'stacked-100-bar'; x: FieldName<T>; series: readonly FieldName<T>[]; orientation?: 'vertical' | 'horizontal'; gap?: number; theme?: string; axes?: ChartSpec<T>['axes'];
}> | Readonly<{
  type: 'stacked-area'; x: FieldName<T>; series: readonly FieldName<T>[]; theme?: string; axes?: ChartSpec<T>['axes'];
}> | Readonly<{
  type: 'bubble'; x: FieldName<T>; y: FieldName<T>; size: FieldName<T>; minRadius?: number; maxRadius?: number; symbol?: ScatterSymbol; theme?: string; axes?: ChartSpec<T>['axes'];
}> | Readonly<{
  type: 'diverging-bar'; x: FieldName<T>; series?: readonly FieldName<T>[]; y?: FieldName<T>; orientation?: 'vertical' | 'horizontal'; gap?: number; theme?: string; axes?: ChartSpec<T>['axes'];
}> | Readonly<{
  type: 'pie' | 'donut'; category?: FieldName<T>; value?: FieldName<T>;
  innerRadius?: number; padAngle?: number; startAngle?: number;
  clockwise?: boolean; showTotal?: boolean; theme?: string; axes?: never;
}> | Readonly<{
  type: 'radar' | 'polar-area' | 'radial-bar'; category?: FieldName<T>; value?: FieldName<T>;
  maxValue?: number; innerRadius?: number; padAngle?: number; startAngle?: number;
  clockwise?: boolean; showGrid?: boolean; theme?: string; axes?: never;
}> | Readonly<{
  type: 'radial-area'; angle?: FieldName<T>; value?: FieldName<T>;
  maxValue?: number; startAngle?: number; clockwise?: boolean; showGrid?: boolean; closeLoop?: boolean;
  theme?: string; axes?: never;
}>;
export type Rect = Readonly<{ x: number; y: number; width: number; height: number }>;
export type Vec2 = Readonly<{ x: number; y: number }>;
export type Size = Readonly<{ width: number; height: number; dpr: number }>;
export type TextMetrics = Readonly<{ width: number; ascent: number; descent: number }>;
export type TextMeasurer = (text: string, fontToken: string) => TextMetrics;
export type SceneNode =
  | Readonly<{ kind: 'group'; id: string; children: readonly SceneNode[]; clipId?: string; clip?: Rect; opacity?: number }>
  | Readonly<{ kind: 'path'; id: string; d: string; stroke?: string; fill?: string; strokeWidth?: number; dash?: readonly number[]; opacity?: number }>
  | Readonly<{ kind: 'rect'; id: string; rect: Rect; fill?: string; stroke?: string; opacity?: number }>
  | Readonly<{ kind: 'sector'; id: string; center: Vec2; innerRadius: number; outerRadius: number;
    startAngle: number; endAngle: number; datumIndex: number; fill: string; stroke?: string; opacity?: number }>
  | Readonly<{ kind: 'polyline'; id: string; xy: Float32Array; stroke: string; lineWidth?: number; indices?: Uint32Array; opacity?: number }>
  | Readonly<{ kind: 'cell-batch'; id: string; rectangles: Float32Array; colors: readonly string[]; indices: Uint32Array; opacity?: number }>
  | Readonly<{ kind: 'financial-batch'; id: string; style: 'candlestick' | 'ohlc'; coordinates: Float32Array; indices: Uint32Array; upColor: string; downColor: string; flatColor: string; opacity?: number }>
  | Readonly<{ kind: 'point-batch'; id: string; xy: Float32Array; radius: number; radii?: Float32Array; symbol?: ScatterSymbol; fill: string; indices?: Uint32Array; opacity?: number }>
  | Readonly<{ kind: 'text'; id: string; at: Vec2; value: string; fontToken: string; fill: string; anchor?: 'start' | 'middle' | 'end'; rotate?: number; opacity?: number }>;
export type SceneFrame = Readonly<{
  revision: number; size: Size; nodes: readonly SceneNode[];
  pickMetadata: ReadonlyMap<string, JsonValue>;
}>;
export type SceneDelta = Readonly<{ addedOrUpdatedIds: readonly string[]; removedIds: readonly string[] }>;
export type HitResult = Readonly<{
  layerId: string; dataId: string; datumIndex: number; screen: Vec2;
  data?: Readonly<{ x: Scalar; y: Scalar }>;
}>;
export type RendererCapabilities = Readonly<{
  text: boolean; vectorExport: boolean; pixelExport: boolean; interactionPicking: boolean;
}>;
export interface RendererSession {
  render(frame: SceneFrame, delta?: SceneDelta): void;
  resize(next: Size): void;
  hitTest?(point: Vec2): HitResult | null;
  dispose(): void;
}
export interface RendererAdapter<Host = unknown> {
  readonly id: string;
  readonly capabilities: RendererCapabilities;
  mount(host: Host, size: Size): RendererSession;
}
export interface ThemeTokens {
  readonly surface: string; readonly plotSurface: string; readonly foreground: string;
  readonly mutedForeground: string; readonly grid: string; readonly focus: string;
  readonly palette: readonly string[]; readonly fontFamily: string; readonly fontSize: number;
}
export interface DataView {
  readonly length: number;
  get(row: number, field: string): Scalar;
  getNumeric(row: number, field: string): number | null;
}
export interface ScaleMapping {
  readonly type: string;
  map(value: number | string): number;
  invert?(position: number): number | string;
}
export interface MarkBuildContext {
  readonly mark: MarkSpec; readonly data: DataView; readonly plot: Rect;
  readonly xScale: ScaleMapping; readonly yScale: ScaleMapping; readonly theme: ThemeTokens;
}
export type MarkFactory = (context: MarkBuildContext) => readonly SceneNode[];
export type TransformFactory = (data: DataView, params: JsonRecord) => DataView;
export type ScaleFactory = (spec: ScaleSpec, domain: readonly (number | string)[], range: readonly [number, number]) => ScaleMapping;
export interface InteractionContext {
  readonly chartId: string; readonly readViewport: () => Rect;
  readonly dispatch: (event: ChartEvent) => void;
}
export interface InteractionController {
  onPointer?(point: Vec2, phase: 'down' | 'move' | 'up' | 'leave'): void;
  onKey?(key: string): void;
  dispose(): void;
}
export type InteractionFactory = (context: InteractionContext) => InteractionController;
export interface ExtensionOptions { readonly validateOptions?: (options: JsonRecord) => void }
export interface PluginRegistry {
  registerMark(id: `plugin:${string}`, factory: MarkFactory, options?: ExtensionOptions): void;
  registerTransform(id: `plugin:${string}`, factory: TransformFactory, options?: ExtensionOptions): void;
  registerScale(id: `plugin:${string}`, factory: ScaleFactory, options?: ExtensionOptions): void;
  registerInteraction(id: `plugin:${string}`, factory: InteractionFactory, options?: ExtensionOptions): void;
  registerTheme(id: `plugin:${string}`, theme: ThemeTokens): void;
}
export interface PluginLease { dispose(): void }
export interface ChartPlugin {
  readonly id: string; readonly version: string; readonly apiVersion: 1;
  setup(registry: PluginRegistry): void | PluginLease;
}
export type ChartEvent =
  | Readonly<{ type: 'pointfocus'; cause: 'pointer' | 'keyboard' | 'api'; hit: HitResult }>
  | Readonly<{ type: 'pointactivate'; cause: 'pointer' | 'keyboard' | 'api'; hit: HitResult }>
  | Readonly<{ type: 'selectionchange'; cause: 'pointer' | 'keyboard' | 'api'; selected: readonly HitResult[] }>
  | Readonly<{ type: 'viewportchange'; cause: 'pointer' | 'keyboard' | 'api'; viewport: Rect; domains: Readonly<{x?:readonly [number,number];y?:readonly [number,number];yRight?:readonly [number,number]}> }>
  | Readonly<{ type: 'crosshairmove'; cause: 'pointer' | 'keyboard' | 'api'; screen: Vec2; data: Readonly<{x:number|string;y:number|string}> }>
  | Readonly<{ type: 'datachange'; revision: number; dataId: string }>
  | Readonly<{ type: 'streamappend'; dataId: string; appended: number; evicted: number; length: number }>
  | Readonly<{ type: 'render'; revision: number }>
  | Readonly<{ type: 'error'; error: Error; source?: string }>;
export type ChartSnapshot = Readonly<{
  revision: number; spec: ChartSpec; dataRevision: number; viewport: Rect;
}>;
export type ChartModel = Readonly<{ frame: SceneFrame; snapshot: ChartSnapshot; views: Readonly<Record<string,DataView>>; coordinates: Readonly<{
  plot: Rect; x: Readonly<{mapping: ScaleMapping;spec: ScaleSpec}>; y: Readonly<{mapping: ScaleMapping;spec: ScaleSpec}>; yRight?: Readonly<{mapping: ScaleMapping;spec: ScaleSpec}>;
}> }>;
export interface CompileOptions {
  readonly size: Size;
  readonly measureText: TextMeasurer;
  readonly themeOverride?: ThemeTokens;
}
export interface GrapheoxEngine {
  /** Create scoped controllers without exposing the plugin registry to applications. */
  createInteractionControllers(spec:ChartSpec,context:InteractionContext):readonly InteractionController[];
  compile<T extends object>(spec: ChartSpec<T>, data: Readonly<Record<string, DataInput<T>>>, options: CompileOptions): ChartModel;
  /** Trusted DataView inputs: used for zero-copy buffered streaming compilation. */
  compileViews<T extends object>(spec: ChartSpec<T>, views: Readonly<Record<string, DataView>>, options: CompileOptions): ChartModel;
  dispose(): void;
}
export interface EngineOptions { readonly plugins?: readonly ChartPlugin[] }
