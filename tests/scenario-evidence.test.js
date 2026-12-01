import test from 'node:test';import assert from 'node:assert/strict';
import {E} from '../src/sim/engine.js';import {scenarioSatisfied,recordScenarioJourney} from '../src/sim/scenarios.js';
function blank(require){const s=E.initial(417,'sandbox');s.nodes=[];s.roads=[];s.buildings=[];s.towns=[{id:1},{id:2}];s.terrain=[];s.scenario={require};s.target=20;return s;}
test('unrelated bridge and unused bridge cannot satisfy challenge',()=>{const s=blank('bridge');s.terrain=[{kind:'river',x:1000,y:0,w:80,h:2400}];let a=E.node(s,500,500),b=E.node(s,700,500),r=E.road(s,a,b);r.kind='bridge';let g=E.graph(s);assert.equal(g.scenarioRoads.size,0);assert.equal(scenarioSatisfied(s,E,g),false);
 a=E.node(s,900,1000);b=E.node(s,1200,1000);r=E.road(s,a,b);r.kind='bridge';g=E.graph(s);assert.ok(g.scenarioRoads.has(r.id));assert.equal(scenarioSatisfied(s,E,g),false);
 recordScenarioJourney(s,g,{usedRoads:[r.id]},{town:1},{town:2});recordScenarioJourney(s,g,{usedRoads:[r.id]},{town:2},{town:1});assert.equal(scenarioSatisfied(s,E,g),true);s.roads=s.roads.filter(x=>x!==r);assert.equal(scenarioSatisfied(s,E,E.graph(s)),false);
});
test('unused directed cycle and standalone overpass do not count',()=>{const s=blank('ring'),a=E.node(s,500,500),b=E.node(s,600,500),c=E.node(s,600,600);E.road(s,a,b,4);E.road(s,b,c,4);E.road(s,c,a,4);let g=E.graph(s);assert.equal(g.scenarioRoads.size,3);assert.equal(scenarioSatisfied(s,E,g),false);s.scenario.require='grade';const d=E.node(s,500,900,1),e=E.node(s,700,900,1);E.road(s,d,e,2,null,1);assert.equal(E.graph(s).scenarioRoads.size,0);});
