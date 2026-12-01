import test from 'node:test';
import assert from 'node:assert/strict';
import {E} from '../src/sim/engine.js';
import {beginRecovery,stepRecoveries,recoveryPositions,recordJourney} from '../src/sim/fleet.js';
import {erasePrivateBuilding} from '../src/sim/transit.js';
test('recovery retains physical car and takes simulation time',()=>{
 const s=E.initial(417,'sandbox'),home=s.buildings.find(b=>b.fleet?.length),a=home.fleet[0],other=s.buildings.find(b=>b.id!==home.id);a.location=other.id;
 assert.ok(beginRecovery(s,a,other));assert.equal(a.carAt,home.id);assert.equal(a.location,other.id);assert.equal(recoveryPositions(s).length,1);stepRecoveries(s);assert.equal(a.state,'transit');s.time=a.recovery.end;stepRecoveries(s);assert.equal(a.location,home.id);assert.equal(a.state,'parked');
});
test('demolition removes references to retired fleet and cancelled queues',()=>{
 const s=E.initial(417,'sandbox'),home=s.buildings.find(b=>b.fleet?.length),a=home.fleet[0],other=s.buildings.find(b=>b.id!==home.id);other.queue.push({fleetId:a.id,origin:other.id,destination:home.id});
 assert.ok(erasePrivateBuilding(s,home.id,E.graph(s)));assert.ok(!s.buildings.some(b=>b.id===home.id));assert.ok(!other.queue.some(q=>q.fleetId===a.id));assert.ok(!s.vehicles.some(v=>v.fleetId===a.id));
});
test('elapsed journey and waiting are separate aggregates',()=>{const s={time:60,stats:{wait:100}};recordJourney(s,10,15);assert.equal(s.stats.tripTime,50);assert.equal(s.stats.measuredWait,15);assert.equal(s.stats.timedTrips,1);});
