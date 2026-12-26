const fs=require('fs'),path=require('path');
const DEMO=path.join(__dirname,'../../dist/demo');if(!fs.existsSync(path.join(__dirname,'demo-store')))fs.cpSync(DEMO,path.join(__dirname,'demo-store'),{recursive:true});
const dir=path.join(__dirname,'demo-store/_expo/static/js/web');
const f=path.join(dir,fs.readdirSync(dir).find(n=>n.startsWith('entry-')&&n.endsWith('.js')));
fs.copyFileSync(path.join(DEMO,'_expo/static/js/web',path.basename(f)),f);let s=fs.readFileSync(f,'utf8');
const start=s.indexOf('{builtFor:"');if(start<0)throw new Error('no tables');
let i=start,depth=0,q=null;
for(;i<s.length;i++){const c=s[i];
  if(q){if(c==='\\'){i++;continue;}if(c===q)q=null;continue;}
  if(c==='"'||c==="'"||c==='`'){q=c;continue;}
  if(c==='{')depth++;else if(c==='}'){depth--;if(depth===0)break;}}
const neu=fs.readFileSync(path.join(__dirname,'record/store-tables.json'),'utf8').trim();
JSON.parse(neu);
s=s.slice(0,start)+neu+s.slice(i+1);
fs.writeFileSync(f,s);
console.log('replaced',i+1-start,'chars with',neu.length,'; next:',JSON.stringify(s.slice(start+neu.length,start+neu.length+40)));
