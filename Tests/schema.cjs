const assert=require('node:assert/strict'),fs=require('node:fs'),M=require('../Resources/schema.js');
const source=JSON.parse(fs.readFileSync(__dirname+'/../../sources/work-platform-data.json','utf8')),before=structuredClone(source);
const migrated=M.migrate(source);assert(migrated.changed);assert.equal(migrated.data.desktopSchemaVersion,2);assert.deepEqual(source,before);const restored={...migrated.data};delete restored.desktopSchemaVersion;assert.deepEqual(restored,before);assert(!M.migrate(migrated.data).changed);
for(const desktopSchemaVersion of [4,-1,1.5,'1',true])assert.throws(()=>M.migrate({...source,desktopSchemaVersion}));
console.log('PASS: additive migration preserves every source field/FOT value and ID, idempotent rerun, future/invalid schema rejected');
