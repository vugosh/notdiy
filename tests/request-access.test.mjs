import {test} from 'node:test';import assert from 'node:assert/strict';import ts from 'typescript';import {readFile} from 'node:fs/promises';
const code=ts.transpileModule(await readFile(new URL('../lib/request-access.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.ESNext}}).outputText;
const {readRequestAccess,requestAccessPath,isRequestAccessToken}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
test('short references never authenticate a request',()=>{assert.equal(isRequestAccessToken('4827'),false);assert.equal(readRequestAccess('#email=a%40example.com&access=4827'),null);});
test('private email link round-trips in a fragment, outside server URL parameters',()=>{const token='a'.repeat(32),path=requestAccessPath('a+test@example.com',token);assert.ok(path.startsWith('/track#'));assert.deepEqual(readRequestAccess(path.slice(path.indexOf('#'))),{email:'a+test@example.com',tracking_number:token});});
