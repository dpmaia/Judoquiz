export type Submission={username:string;correct:number|null};
export const gradeLabels:Record<string,string>={best:'Maior nota',last:'Última nota',first:'Primeira nota',average:'Média'};

// The API orders completed attempts by submission time.
export function considered(rows:Submission[],rule:string,size:number){
  if(!rows.length||size<=0||rows.some(r=>r.correct===null))return null;
  const scores=rows.map(r=>100*r.correct!/size);
  switch(rule){
    case 'best':return Math.max(...scores);
    case 'first':return scores[0];
    case 'last':return scores[scores.length-1];
    case 'average':return scores.reduce((sum,s)=>sum+s,0)/scores.length;
    default:return null;
  }
}

export function classReport(audience:string[],rows:Submission[],rule:string,size:number){
  const submitted=new Map<string,Submission[]>();
  for(const row of rows){
    const entries=submitted.get(row.username)??[];
    entries.push(row);
    submitted.set(row.username,entries);
  }
  const pending=audience.filter(name=>!submitted.has(name));
  const delivered=audience.filter(name=>submitted.has(name));
  const scores=delivered.map(name=>considered(submitted.get(name)!,rule,size));
  const mean=scores.length&&scores.every(score=>score!==null)
    ?scores.reduce((sum,s)=>sum+s,0)/scores.length:null;
  return {pending,delivered,mean,submitted};
}
