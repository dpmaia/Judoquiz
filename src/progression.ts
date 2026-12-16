import { grades } from './content';
import type { Grade } from './domain';

export const whiteBelt: Grade = {...grades[0], id: 'branca', name: 'Branca', order: -1, colors: ['#f8f8f5']};
export const virtualGrades = [whiteBelt, ...grades];
const entries = [0,100,250,450,700,1000,1350,1750,2200,2700,3300,4000];
export const progression = {
  correctPoints: 10, wrongPenalty: 15,
  thresholds: virtualGrades.map(({id},i) => ({
    gradeId:id, minimum:entries[i], keep:i ? entries[i]-(entries[i]-entries[i-1])/5 : 0
  })),
};
export function applyScore(score:number,currentGrade:string,quizGrade:string,correct:number,wrong:number){
  if(currentGrade!==quizGrade) return {score,gradeId:currentGrade,scoreDelta:0};
  const next=Math.min(2147483647,Math.max(0,score+correct*progression.correctPoints-wrong*progression.wrongPenalty));
  const levels=progression.thresholds;
  let i=Math.max(0,levels.findIndex(row=>row.gradeId===currentGrade));
  while(i>0 && next<levels[i].keep) i--;
  while(i+1<levels.length && next>=levels[i+1].minimum) i++;
  return {score:next,gradeId:levels[i].gradeId,scoreDelta:next-score};
}
