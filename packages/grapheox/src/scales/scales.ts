import type { ScaleMapping, ScaleSpec } from '../core/types.js';
export function createScale(spec: ScaleSpec, values: readonly (number | string)[], range: readonly [number, number]): ScaleMapping {
  const [r0, r1] = range;
  if (!Number.isFinite(r0) || !Number.isFinite(r1)) throw new RangeError('Scale range must be finite');
  if (spec.type === 'band') {
    const domain = spec.domain ?? Array.from(new Set(values.map(String)));
    if (new Set(domain).size !== domain.length) throw new RangeError('Band domain contains duplicates');
    const pad = spec.padding ?? 0.1;
    if (!Number.isFinite(pad) || pad < 0 || pad >= 1) throw new RangeError('Band padding must be in [0,1)');
    const indexes = new Map(domain.map((v, i) => [v, i]));
    const span = domain.length + pad * 2;
    const step = domain.length ? (r1-r0)/span : 0;
    return Object.freeze({type: 'band', map(v: number | string): number {
      const i = indexes.get(String(v)); return i === undefined ? Number.NaN : r0 + (pad+i+0.5)*step;
    }, invert(pos: number): string { if (!domain.length) throw new RangeError('Cannot invert empty band');
      const index = Math.max(0, Math.min(domain.length-1, Math.floor((pos-r0)/step-pad)));
      return domain[index] ?? '';
    }});
  }
  if (!['linear','log','symlog','time'].includes(spec.type)) throw new Error(`Unregistered scale type: ${spec.type}`);
  const d = ('domain' in spec ? spec.domain : undefined) ?? extent(values, spec.type === 'log');
  if (!d || !Number.isFinite(d[0]) || !Number.isFinite(d[1])) throw new RangeError(`Cannot infer ${spec.type} domain from empty/nonfinite values`);
  let [d0,d1] = d;
  if (spec.type === 'log' && (d0 <= 0 || d1 <= 0)) throw new RangeError('Log domains require positive endpoints');
  if (spec.type === 'log' && (spec.base ?? 10) <= 1) throw new RangeError('Log base must be > 1');
  if (spec.type === 'symlog' && (!Number.isFinite(spec.constant ?? 1) || (spec.constant ?? 1) <= 0)) throw new RangeError('Symlog constant must be positive and finite');
  // A constant domain remains invertible and finite by expanding symmetrically.
  if (d0 === d1) { const spread = Math.max(Math.abs(d0) * 0.01, Number.MIN_VALUE * 10); d0 -= spread; d1 += spread; }
  if (spec.type === 'log' && d0 <= 0) d0 = Math.min(d[0], d[1]) / 10;
  const base = spec.type === 'log' ? Math.log(spec.base ?? 10) : 1;
  const constant = spec.type === 'symlog' ? (spec.constant ?? 1) : 1;
  const forward = (v: number): number => spec.type === 'log' ? Math.log(v)/base :
    spec.type === 'symlog' ? Math.sign(v) * Math.log1p(Math.abs(v)/constant) : v;
  const backward = (v: number): number => spec.type === 'log' ? Math.exp(v*base) :
    spec.type === 'symlog' ? Math.sign(v) * Math.expm1(Math.abs(v))*constant : v;
  const a = forward(d0), b = forward(d1);
  if (!Number.isFinite(a) || !Number.isFinite(b) || a === b) throw new RangeError(`Invalid ${spec.type} transformed domain`);
  const delta = b-a;
  const robustFraction = (value:number):number => {
    if (Number.isFinite(delta) && delta !== 0) return (value-a)/delta;
    // Avoid intermediate overflow for domains such as [-1e308, 1e308].
    return ((value/2)-(a/2))/((b/2)-(a/2));
  };
  return Object.freeze({
    type: spec.type,
    map(value: number | string): number {
      const v = typeof value === 'number' ? value : Number(value);
      if (!Number.isFinite(v) || (spec.type === 'log' && v <= 0)) return Number.NaN;
      return r0 + robustFraction(forward(v)) * (r1-r0);
    },
    invert(position: number): number {
      if (!Number.isFinite(position)) return Number.NaN;
      if (r1===r0) return backward((a+b)/2);
      const fraction=(position-r0)/(r1-r0);
      return Number.isFinite(delta) ? backward(a + fraction * delta) : backward(2*((a/2)+fraction*((b/2)-(a/2))));
    },
  });
}
function extent(values: readonly (number | string)[], positiveOnly: boolean): [number,number] | null {
  let min = Infinity, max = -Infinity;
  for (const item of values) {
    if (typeof item !== 'number' || !Number.isFinite(item)) continue;
    if (positiveOnly && item <= 0) continue;
    min = Math.min(min, item); max = Math.max(max, item);
  }
  return min === Infinity ? null : [min,max];
}
export function domainForNumeric(values: readonly number[], includeZero = false): readonly [number,number] {
  let min=Infinity,max=-Infinity;
  for(const v of values) if(Number.isFinite(v)) {min=Math.min(min,v);max=Math.max(max,v);}
  if(min===Infinity)return [0,1];
  return [includeZero ? Math.min(0,min) : min, includeZero ? Math.max(0,max) : max];
}
