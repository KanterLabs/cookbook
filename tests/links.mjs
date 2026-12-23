import fs from 'node:fs';
import typescript from 'typescript';
import assert from 'node:assert/strict';
const result=typescript.transpileModule(fs.readFileSync('src/lib/server/sources.ts','utf8'),{compilerOptions:{target:typescript.ScriptTarget.ES2022,module:typescript.ModuleKind.ESNext}});
const name=new URL('./.source-test-'+process.pid+'.mjs',import.meta.url);
fs.writeFileSync(name,result.outputText);
const {extractPage}=await import(name.href).finally(()=>fs.unlinkSync(name));
for(const url of ['http://127.0.0.1/','http://10.0.0.1/','https://[::1]/','http://127.1/','file:///tmp/a','https://127.0.0.1:123/'])await assert.rejects(()=>extractPage(url,-1));
console.log('Local sources denied');
if(process.argv.includes("--live"))for(const link of ['https://www.kingarthurbaking.com/recipes/classic-birthday-cake-recipe','https://www.simplyrecipes.com/recipes/banana_bread/']){
 try{const r=await extractPage(link,-1);console.log(new URL(link).hostname,r.options.length,r.text.length,r.text.includes('recipeIngredient'))}
 catch(e){console.log(new URL(link).hostname,'blocked',e.code||e.name)}
}
