/** Bounded ring for streaming data, deliberately independent of DOM and renderers. */
import type {DataInput,DataView,Row,Scalar} from '../core/types.js';

export interface StreamOptions {
  /** Hard cap for retained rows, including initial data. */
  readonly maxPoints: number;
  /** Event-time retention interval, in milliseconds (inclusive boundary). */
  readonly windowMs?: number;
  /** Required numeric millisecond timestamp field when windowMs is specified. */
  readonly timeField?: string;
  /** Maximum draw frequency; ingestion is never tied to display FPS. */
  readonly maxFPS?: number;
}
export interface StreamStats {
  readonly length: number;
  readonly accepted: number;
  readonly evicted: number;
  readonly latestTime: number | null;
}
export interface AppendResult {
  readonly appended: number;
  readonly evicted: number;
  readonly length: number;
}
type SafeRow = Readonly<Record<string,Scalar>>;
function validateOptions(options:StreamOptions):void {
  if(!Number.isSafeInteger(options.maxPoints)||options.maxPoints<1||options.maxPoints>10_000_000)throw new RangeError('maxPoints must be an integer from 1 to 10000000');
  if(options.maxFPS!==undefined&&(!Number.isFinite(options.maxFPS)||options.maxFPS<1||options.maxFPS>120))throw new RangeError('maxFPS must be between 1 and 120');
  if(options.windowMs!==undefined&&(!Number.isFinite(options.windowMs)||options.windowMs<=0))throw new RangeError('windowMs must be finite and positive');
  if(options.windowMs!==undefined&&(!options.timeField||!options.timeField.trim()))throw new Error('timeField is required with windowMs');
}
function checked(row:unknown):SafeRow {
  if(!row||typeof row!=='object'||Array.isArray(row)||Object.getPrototypeOf(row)!==Object.prototype&&Object.getPrototypeOf(row)!==null)throw new TypeError('Stream row must be a plain object');
  const clone:Record<string,Scalar>=Object.create(null) as Record<string,Scalar>;
  for(const [field,value] of Object.entries(row)){
    if(value!==null&&typeof value!=='string'&&typeof value!=='boolean'&&typeof value!=='number')throw new TypeError(`Invalid streaming value in ${field}`);
    clone[field]=value;
  }
  return Object.freeze(clone);
}
/** Each append is O(1) amortized. Read by retained index is O(1). */
export class StreamBuffer implements DataView {
  readonly options:StreamOptions;
  #ring:(SafeRow|undefined)[];
  #head=0;
  #size=0;
  #accepted=0;
  #evicted=0;
  #latest:number|null=null;
  constructor(options:StreamOptions){validateOptions(options);this.options=Object.freeze({...options});this.#ring=new Array(options.maxPoints);}
  get length():number{return this.#size;}
  get stats():StreamStats{return Object.freeze({length:this.#size,accepted:this.#accepted,evicted:this.#evicted,latestTime:this.#latest});}
  get(row:number,field:string):Scalar{
    if(!Number.isSafeInteger(row)||row<0||row>=this.#size)throw new RangeError(`Data row index out of bounds: ${row}`);
    return this.#ring[(this.#head+row)%this.#ring.length]?.[field]??null;
  }
  getNumeric(row:number,field:string):number|null{const v=this.get(row,field);return typeof v==='number'&&Number.isFinite(v)?v:null;}
  #drop():void{if(this.#size===0)return;this.#ring[this.#head]=undefined;this.#head=(this.#head+1)%this.#ring.length;this.#size--;this.#evicted++;}
  append(row:Row):AppendResult{return this.appendBatch([row]);}
  /** Atomic validation: malformed/out-of-order batches leave the buffer untouched. */
  appendBatch(rows:readonly Row[]):AppendResult{
    if(!Array.isArray(rows))throw new TypeError('appendBatch expects a row array');
    const validated:SafeRow[]=[];
    let last=this.#latest;
    for(const source of rows){
      const copy=checked(source);
      if(this.options.timeField){
        const time=copy[this.options.timeField];
        if(typeof time!=='number'||!Number.isFinite(time))throw new TypeError('Stream timestamps must be finite numbers in milliseconds');
        if(last!==null&&time<last)throw new RangeError('Streaming timestamps must be nondecreasing');
        last=time;
      }
      validated.push(copy);
    }
    const before=this.#evicted;
    for(const row of validated){
      if(this.#size===this.#ring.length)this.#drop();
      this.#ring[(this.#head+this.#size)%this.#ring.length]=row;
      this.#size++;this.#accepted++;
      if(this.options.timeField)this.#latest=row[this.options.timeField] as number;
      if(this.options.windowMs!==undefined&&this.#latest!==null){
        const threshold=this.#latest-this.options.windowMs;
        while(this.#size&&((this.#ring[this.#head]?.[this.options.timeField!] as number)<threshold))this.#drop();
      }
    }
    return Object.freeze({appended:validated.length,evicted:this.#evicted-before,length:this.#size});
  }
  /** Initial arrays and typed columns are copied into the owned ring, never aliased. */
  static fromInput<T extends object>(input:DataInput<T>,options:StreamOptions):StreamBuffer{
    const b=new StreamBuffer(options);
    if(Array.isArray(input)){
      for(let i=0;i<input.length;i++)b.append(input[i] as Row);
    }else{
      const columns=input as Extract<DataInput<T>,{kind:'columns'}>;
      if(columns.kind!=='columns'||!Number.isSafeInteger(columns.length)||columns.length<0)throw new TypeError('Invalid column input');
      for(const [key,col] of Object.entries(columns.columns))if(col.length!==columns.length)throw new RangeError(`Column ${key} length mismatch`);
      for(let i=0;i<columns.length;i++){
        const row:Record<string,Scalar>={};
        for(const [key,col] of Object.entries(columns.columns))row[key]=col[i]??null;
        b.append(row);
      }
    }
    return b;
  }
}
