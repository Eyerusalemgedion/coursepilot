// MADE-UP content for the live smoke test (ADR-048). Nothing here is about a
// real person, course or university, so it is safe to send to any provider,
// including Gemini's free tier, whose terms allow Google to read and train on it.

export const RESOURCE = {
  title: "Notes: binary search",
  text: `Binary search finds a value in a sorted list by halving the search range each step.
Start with low at the first index and high at the last index. Look at the middle element.
If the middle element equals the target, the search is done. If the target is smaller, continue in the left half; otherwise continue in the right half.
Because the range halves every step, binary search needs at most about log2(n) comparisons for a list of n items.
The list must be sorted first; on an unsorted list the answer can be wrong.
A common bug is computing the middle as (low + high) / 2 in languages with fixed-size integers, which can overflow; low + (high - low) / 2 avoids it.`,
};

export const ANNOUNCEMENT = {
  text: `Subject: CSX 2041 Data Structures — midterm exam moved
Dear students, the midterm exam for CSX 2041 will now take place on 12 March 2027 at 09:00 in Hall B instead of 10 March. Bring your student ID. — Dr. Example Teacher, Department of Example Studies`,
  expected: { category: "exam" as const, courseCode: "CSX2041" },
};

export const EXTRACTION_TEXT = {
  text: `Week 6 reminders from the Example Faculty:
- CSX 2041 lab report 3 is due on 5 March 2027 at 23:59 on the course page.
- MTX 1102 quiz 2 is on 8 March 2027, 14:00.
- Registration for next semester opens 15 March 2027 and closes 22 March 2027.`,
  expected: { courseCodes: ["CSX2041", "MTX1102"], dates: ["2027-03-05", "2027-03-08", "2027-03-15", "2027-03-22"] },
};
