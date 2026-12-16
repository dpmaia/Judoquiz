import {expect,it} from 'vitest';
import {classReport,considered} from './report';

const rows=[{username:'ana',correct:0},{username:'ana',correct:10},{username:'ana',correct:5},{username:'bia',correct:0}];
it.each([['first',0],['last',25],['average',25],['best',50]] as const)('calcula uma nota por aluno com a regra %s',(rule,mean)=>{
  const report=classReport(['ana','bia','caio'],rows,rule,10);
  expect(report.mean).toBe(mean);
  expect(report.pending).toEqual(['caio']);
  expect(report.delivered).toEqual(['ana','bia']);
});
it('exclui ex-alunos do denominador sem perder entregas e não converte acesso restrito em zero',()=>{
  const report=classReport(['bia'],rows,'best',10);
  expect(report.mean).toBe(0);
  expect(report.submitted.get('ana')).toHaveLength(3);
  expect(considered([{username:'a',correct:null}],'first',2)).toBeNull();
  expect(classReport(['a'],[],'best',1).mean).toBeNull();
});
