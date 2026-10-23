/** Safe, deterministic JSON extraction. No eval, getters inherited from prototypes, or implicit coercions. */
import type {Row,Scalar} from '../core/types.js';
export type JsonPath = string | readonly (string | number)[];
export type ValueType = 'string' | 'number' | 'boolean' | 'date-ms';
export interface FieldMapping {
  readonly path: JsonPath;
  readonly type?: ValueType;
  readonly required?: boolean;
  readonly default?: Scalar;
}
export type FieldSelector = JsonPath | FieldMapping;
export interface PrepareOptions {
  readonly rows: JsonPath;
  readonly fields: Readonly<Record<string,FieldSelector>>;
  /** Optional ID included in diagnostics. */
  readonly dataId?: string;
}
const blocked = new Set(['__proto__','prototype','constructor']);
const own = (o:object, k:string)=>Object.prototype.hasOwnProperty.call(o,k);
function segments(path:JsonPath):(string|number)[] {
  const items=typeof path==='string'?path.split('.'):Array.from(path);
  if(!items.length||items.some(x=>typeof x==='string'&&!x||typeof x==='number'&&(!Number.isSafeInteger(x)||x<0)))
    throw new TypeError('JSON paths require nonempty dot-separated keys or nonnegative integer indices');
  for(const key of items)if(blocked.has(String(key)))throw new TypeError(`Unsafe JSON path segment: ${String(key)}`);
  return items;
}
export function readPath(source:unknown,path:JsonPath):unknown {
  let value=source;
  for(const key of segments(path)){
    if(value===null||typeof value!=='object'||!own(value,String(key)))return undefined;
    // JSON payloads are data, not executable objects; refuse accessor properties.
    const descriptor=Object.getOwnPropertyDescriptor(value,String(key));
    if(!descriptor||!('value'in descriptor))throw new TypeError(`Accessor properties are not allowed in JSON data: ${String(key)}`);
    value=descriptor.value;
  }
  return value;
}
function convert(value:unknown,type:ValueType|undefined,where:string):Scalar {
  if(value===null)return null;
  if(type==='date-ms'){
    if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(value))throw new TypeError(`${where}: expected an ISO 8601 timestamp with timezone`);
    const ms=Date.parse(value);
    if(!Number.isFinite(ms))throw new TypeError(`${where}: invalid ISO timestamp`);
    return ms;
  }
  if(type==='number'){
    if(typeof value==='number'&&Number.isFinite(value))return value;
    if(typeof value==='string'&&value.trim()!==''&&Number.isFinite(Number(value)))return Number(value);
    throw new TypeError(`${where}: expected a finite number or numeric string`);
  }
  if(type==='boolean'){
    if(typeof value==='boolean')return value;
    if(value==='true')return true;
    if(value==='false')return false;
    throw new TypeError(`${where}: expected boolean or 'true'/'false'`);
  }
  if(type==='string'){
    if(typeof value==='string')return value;
    if(typeof value==='number'&&Number.isFinite(value)||typeof value==='boolean')return String(value);
    throw new TypeError(`${where}: expected a scalar string-compatible value`);
  }
  if(typeof value==='string'||typeof value==='boolean'||typeof value==='number'&&Number.isFinite(value))return value;
  throw new TypeError(`${where}: expected a scalar JSON value; select a nested field or specify a conversion`);
}
export function prepareData(source:unknown,options:PrepareOptions):readonly Row[] {
  if(!options||!options.fields||!Object.keys(options.fields).length)throw new TypeError('prepareData requires at least one field mapping');
  const rows=readPath(source,options.rows),id=options.dataId??'main';
  if(!Array.isArray(rows))throw new TypeError(`Dataset ${id}: rows path does not resolve to an array`);
  const mappings=Object.entries(options.fields).map(([field,selector])=>{
    if(!field.trim()||blocked.has(field))throw new TypeError(`Dataset ${id}: unsafe or empty output field ${field}`);
    const normalized:FieldMapping=typeof selector==='string'||Array.isArray(selector)?{path:selector as JsonPath}:selector as FieldMapping;
    segments(normalized.path);return [field,normalized] as const;
  });
  return Object.freeze(rows.map((entry,index)=>{
    if(!entry||typeof entry!=='object'||Array.isArray(entry))throw new TypeError(`Dataset ${id} row ${index}: expected an object`);
    const out:Record<string,Scalar>=Object.create(null) as Record<string,Scalar>;
    for(const [field,rule] of mappings){
      let value=readPath(entry,rule.path);
      const where=`Dataset ${id} row ${index} field ${field}`;
      if(value===undefined){
        if(rule.required)throw new TypeError(`${where}: required path is missing`);
        value=rule.default??null;
      }
      out[field]=convert(value,rule.type,where);
    }
    return Object.freeze(out);
  }));
}
