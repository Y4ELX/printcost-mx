import {parseGcode} from './gcode.js';
self.onmessage=async ({data})=>{
 try {self.postMessage({meta:parseGcode(await data.text())});}
 catch(e){self.postMessage({error:e.message});}
};
