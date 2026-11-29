'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const {generate,presets}=require('./make-fixture.cjs'),project=require('./project.cjs');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'album-kit-qa-'));
try{
 for(const preset of presets){const target=path.join(root,preset);const result=generate(target,preset),config=project.load(target);project.check(config);assert.equal(result.chapters,config.chapters.length);assert.equal(project.assets(config).length,4);assert.throws(()=>generate(target,preset),/上書き/);if(preset==='all'){assert.equal(result.pages,840);assert(config.chapters[0].pages.some(p=>p.backgroundColor));}}
 assert.throws(()=>generate(path.join(root,'invalid'),'oops'),/プリセット/);
 assert(!fs.existsSync(path.join(root,'invalid')));
 console.log('PASS: isolated fixture presets, original assets, long content, 840 pages, effects and overwrite protection.');
}finally{fs.rmSync(root,{recursive:true,force:true});}
