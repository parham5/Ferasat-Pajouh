// Inputs are calendar dates in the academy timezone. A learner has until midnight to continue.
export function studyStreak(days:string[],today:string) {
  const end=Date.parse(today);
  const unique=new Set(days.map(day=>Date.parse(day)).filter(day=>day<=end && Number.isFinite(day)));
  let current=0,best=0;
  let run=0,last=-Infinity;
  for(const date of [...unique].sort((a,b)=>a-b)){
    run=date-last===86400000?run+1:1;
    best=Math.max(best,run);
    last=date;
  }
  if(end-last<=86400000)current=run;
  return {current,best,activeToday:unique.has(end)};
}
