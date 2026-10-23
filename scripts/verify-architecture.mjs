import {readFileSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
const src=fileURLToPath(new URL('../packages/grapheox/src/',import.meta.url));
const dirs=['core','data','scales','scene','layout','marks','scientific','streaming'];
function files(dir){return readdirSync(dir,{withFileTypes:true}).flatMap(entry=>entry.isDirectory()?files(join(dir,entry.name)):entry.name.endsWith('.ts')?[join(dir,entry.name)]:[]);}
for(const name of dirs)for(const file of files(join(src,name))){
  const code=readFileSync(file,'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*|(['"`])(?:\\.|(?!\1)[\s\S])*?\1/g,'');
  if(/\b(?:window|document|HTMLElement|SVGElement|CanvasRenderingContext2D|React|Vue)\b/.test(code))throw new Error(`DOM or framework usage in headless module: ${file}`);
  if(/\b(?:eval|Function)\s*\(/.test(code))throw new Error(`Dynamic code execution in core: ${file}`);
}
console.log('Headless dependency boundary verified.');
