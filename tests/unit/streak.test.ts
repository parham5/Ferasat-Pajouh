import {expect,test} from "vitest";
import {studyStreak} from "../../lib/services/streak";
test("streaks ignore duplicates, gaps, future entries and invalid dates",()=>{
  expect(studyStreak(["2026-03-03","2026-03-02","2026-03-03","2026-03-05","bad"],"2026-03-04")).toEqual({current:2,best:2,activeToday:false});
  expect(studyStreak(["2026-03-01","2026-03-02"],"2026-03-04")).toEqual({current:0,best:2,activeToday:false});
  expect(studyStreak([],"2026-03-04").current).toBe(0);
});
test("streaks continue across year and leap day boundaries",()=>{
  expect(studyStreak(["2025-12-31","2026-01-01"],"2026-01-01")).toEqual({current:2,best:2,activeToday:true});
  expect(studyStreak(["2024-02-28","2024-02-29","2024-03-01"],"2024-03-01").current).toBe(3);
});
