import type {
  ChartPlugin, ExtensionOptions, InteractionFactory, JsonRecord, MarkFactory,
  PluginRegistry, ScaleFactory, ThemeTokens, TransformFactory
} from './types.js';
import {validateTheme} from '../themes/index.js';
interface Registered<T> {factory:T; validateOptions?: (options:JsonRecord)=>void}
export class EnginePlugins {
  readonly marks=new Map<string,Registered<MarkFactory>>();
  readonly scales=new Map<string,Registered<ScaleFactory>>();
  readonly transforms=new Map<string,Registered<TransformFactory>>();
  readonly interactions=new Map<string,Registered<InteractionFactory>>();
  readonly themes=new Map<string,ThemeTokens>();
  readonly #leases: {dispose():void}[]=[];
  #disposed=false;
  constructor(plugins: readonly ChartPlugin[]) {
    const ids=new Set<string>();
    try {
      for (const plugin of plugins) {
        if (!plugin.id || ids.has(plugin.id)) throw new Error(`Invalid/duplicate plugin ID: ${plugin.id}`);
        if (plugin.apiVersion !== 1) throw new Error(`Plugin ${plugin.id}: unsupported API version ${String(plugin.apiVersion)}`);
        ids.add(plugin.id);
        const registrar:PluginRegistry = {
          registerMark:(id,factory,opts)=>this.add(this.marks,id,factory,opts),
          registerScale:(id,factory,opts)=>this.add(this.scales,id,factory,opts),
          registerTransform:(id,factory,opts)=>this.add(this.transforms,id,factory,opts),
          registerInteraction:(id,factory,opts)=>this.add(this.interactions,id,factory,opts),
          registerTheme:(id,theme)=>{
            this.checkId(id);if(this.themes.has(id)) throw new Error(`Duplicate theme: ${id}`);
            validateTheme(theme);this.themes.set(id,Object.freeze({...theme,palette:Object.freeze([...theme.palette])}));
          },
        };
        const lease=plugin.setup(Object.freeze(registrar));
        if (lease) this.#leases.push(lease);
      }
    } catch(error) {try{this.dispose();}catch{/* preserve original setup failure */}throw error;}
  }
  private checkId(id:string):void {if (!id.startsWith('plugin:') || id.length <= 7) throw new Error(`Invalid extension ID: ${id}`);}
  private add<T>(map:Map<string,Registered<T>>,id:string,factory:T,opts?:ExtensionOptions):void {
    this.checkId(id);
    if(map.has(id))throw new Error(`Duplicate extension: ${id}`);
    if(typeof factory!=='function')throw new TypeError(`Extension factory must be callable: ${id}`);
    map.set(id, opts?.validateOptions ? {factory,validateOptions:opts.validateOptions}:{factory});
  }
  checkOptions(entry:Registered<unknown>, options:JsonRecord|undefined,id:string):void {
    if (!entry.validateOptions && options && Object.keys(options).length) throw new Error(`${id} requires validateOptions for nonempty options`);
    entry.validateOptions?.(options ?? {});
  }
  dispose():void {
    if(this.#disposed)return;this.#disposed=true;
    const errors:unknown[]=[];
    for(const lease of [...this.#leases].reverse())try{lease.dispose();}catch(e){errors.push(e);}
    this.marks.clear();this.scales.clear();this.themes.clear();this.transforms.clear();this.interactions.clear();
    if(errors.length)throw new AggregateError(errors,'Plugin teardown failed');
  }
}
