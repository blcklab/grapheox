import type { Column, DataInput, DataView, Scalar } from '../core/types.js';
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
function scalar(value: unknown): Scalar {
  if (value === null || typeof value === 'string' || typeof value === 'boolean' || typeof value === 'number') return value;
  throw new TypeError('Data cells must be number, string, boolean or null');
}
export function dataView<T extends object>(input: DataInput<T>): DataView {
  if (Array.isArray(input)) {
    const copied = input.map((item, index) => {
      if (!isRecord(item)) throw new TypeError(`Data row ${index} must be an object`);
      const record: Record<string, Scalar> = Object.create(null) as Record<string, Scalar>;
      for (const [key, value] of Object.entries(item)) record[key] = scalar(value);
      return Object.freeze(record);
    });
    return Object.freeze({
      length: copied.length,
      get(row: number, field: string): Scalar { checkIndex(row, copied.length); return copied[row]?.[field] ?? null; },
      getNumeric(row: number, field: string): number | null { const value = this.get(row, field); return typeof value === 'number' && Number.isFinite(value) ? value : null; },
    });
  }
  if (!('kind' in input) || input.kind !== 'columns') throw new TypeError('Data must be rows or {kind:"columns",columns,length}');
  if (!Number.isSafeInteger(input.length) || input.length < 0) throw new RangeError('Columnar data length must be a nonnegative safe integer');
  const copied = new Map<string, Column>();
  for (const [key, source] of Object.entries(input.columns)) {
    if (!Array.isArray(source) && !isNumericTypedArray(source)) throw new TypeError(`Invalid column: ${key}`);
    if (source.length !== input.length) throw new RangeError(`Column ${key}: expected length ${input.length}, got ${source.length}`);
    copied.set(key, Array.isArray(source) ? Object.freeze(source.map(scalar)) : (source as Exclude<Column, readonly Scalar[]>).slice());
  }
  const length = input.length;
  return Object.freeze({
    length,
    get(row: number, field: string): Scalar { checkIndex(row, length); return copied.get(field)?.[row] ?? null; },
    getNumeric(row: number, field: string): number | null { const value = this.get(row, field); return typeof value === 'number' && Number.isFinite(value) ? value : null; },
  });
}
function checkIndex(index: number, length: number): void {
  if (!Number.isSafeInteger(index) || index < 0 || index >= length) throw new RangeError(`Data row index out of bounds: ${index}`);
}
function isNumericTypedArray(v: unknown): v is Exclude<Column, readonly Scalar[]> {
  return v instanceof Float32Array || v instanceof Float64Array || v instanceof Int8Array || v instanceof Uint8Array ||
    v instanceof Int16Array || v instanceof Uint16Array || v instanceof Int32Array || v instanceof Uint32Array;
}
/** A small, explicit M1 revisioned store. Appending and streaming arrive in M6. */
export class DataStore {
  #revision = 0;
  #views = new Map<string, DataView>();
  get revision(): number { return this.#revision; }
  replace<T extends object>(datasets: Readonly<Record<string, DataInput<T>>>): void {
    const next = new Map<string, DataView>();
    for (const [id, input] of Object.entries(datasets)) {
      if (!id.trim()) throw new Error('Dataset ID must not be blank');
      next.set(id, dataView(input));
    }
    this.#views = next;
    this.#revision++;
  }
  replaceViews(views:Readonly<Record<string,DataView>>):void {
    const next=new Map<string,DataView>();
    for(const [id,view] of Object.entries(views)){
      if(!id.trim())throw new Error('Dataset ID must not be blank');
      if(!view||!Number.isSafeInteger(view.length)||view.length<0||typeof view.get!=='function'||typeof view.getNumeric!=='function')throw new TypeError(`Invalid data view: ${id}`);
      next.set(id,view);
    }
    this.#views=next;this.#revision++;
  }
  get(id: string): DataView {
    const view = this.#views.get(id);
    if (!view) throw new Error(`Unknown dataId: ${id}`);
    return view;
  }
  clear(): void { this.#views.clear(); this.#revision++; }
}
