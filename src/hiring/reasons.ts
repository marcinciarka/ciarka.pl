// What the rejection slip says, by the round the run ended in. One list per
// round, in the order of STAGES in course.ts. slip.test.ts checks the counts.
//
// The first line of each list is the one a player sees on their first
// rejection in that round. A slip link stores the index, so reordering a list
// changes what links that are already shared will show.

export const REASONS_PER_STAGE = 20;

export const REASONS: string[][] = [
  // screening call
  [
    "We need someone who can start last month.",
    "We went with an internal candidate.",
    "You answered the phone. Nobody expected that.",
    "The hiring manager is on holiday until further notice.",
    "The department was restructured this morning.",
    "Your salary range was a number.",
    "You asked what the company does.",
    "The call dropped. We took it as a sign.",
    "You were five minutes early. It unsettled us.",
    "Your application is important to us. Please hold.",
    "Your notice period is longer than our runway.",
    "You sounded too relaxed about the on-call rota.",
    "We are pausing hiring to focus on hiring.",
    "Your CV had the right keywords in the wrong order.",
    "You are remote. So is our interest.",
    "We wanted five years of a tool released in March.",
    "Your LinkedIn photo did not match our brand colours.",
    "The position was a market research exercise.",
    "We loved you. The spreadsheet did not.",
    "The founder had a different feeling by lunchtime.",
  ],
  // DSA round
  [
    "Your solution was O(n). We were hoping for O(wow).",
    "You did not invert the binary tree with enough joy.",
    "You asked about the input size. Bold.",
    "The whiteboard marker was dry. We blame you.",
    "You used a hash map again.",
    "Our interviewer only knew the answer one way.",
    "You solved it too fast. It must have been memorised.",
    "You solved it too slowly. It was not memorised.",
    "You named a variable i. We use idx here.",
    "The optimal answer needed a paper from 1987.",
    "You did not think out loud, loudly enough.",
    "You forgot the edge case we forgot to mention.",
    "Recursion made the interviewer dizzy.",
    "We have never used this at work either.",
    "The hint we gave you was for a different problem.",
    "Your code was readable. That is not what we test.",
    "The compiler agreed with you. We did not.",
    "The test case was wrong. You pointed it out.",
    "Dynamic programming was neither, in your case.",
    "The interviewer was also seeing it for the first time.",
  ],
  // take-home task
  [
    "Thank you. We have shipped your solution.",
    "Your four-hour task looked like four hours of work.",
    "We wanted production quality, for free, by Monday.",
    "The README did not make us feel anything.",
    "You used the framework we said was optional.",
    "You did not use the framework we said was optional.",
    "Nobody had time to open the repository.",
    "Your tests passed. Suspicious.",
    "The reviewer opened it on a phone, on a train.",
    "Your commit messages were too honest.",
    "We changed the requirements after you sent it.",
    "It worked on your machine and, annoyingly, on ours.",
    "Tabs or spaces? The reviewer prefers the one you skipped.",
    "Our reviewer left. Your PR is still open.",
    "You did the bonus section. Show-off.",
    "You skipped the bonus section. Lazy.",
    "It was not built the way our intern would build it.",
    "Your weekend was not as free as we assumed.",
    "We expected microservices for the to-do list.",
    "The task was retired while you were doing it.",
  ],
  // system design
  [
    "Your design would have worked. Ours does not.",
    "You did not draw enough boxes.",
    "You drew too many boxes.",
    "You said it depends. It did, but still.",
    "You forgot to mention Kafka.",
    "You mentioned Kafka.",
    "You sized it for our users, not for a billion.",
    "One database was not ambitious enough.",
    "Your arrows pointed the wrong way, spiritually.",
    "You asked what the requirements were.",
    "No blockchain. In this economy.",
    "The cache invalidated our confidence in you.",
    "You handled the failure case. We never have.",
    "You found the bottleneck. It was in the room with us.",
    "We ran out of whiteboard before you ran out of ideas.",
    "You kept it simple. We are not a simple company.",
    "The interviewer wanted the design from their last job.",
    "Your estimate was correct, which felt arrogant.",
    "You did not say eventually consistent, eventually.",
    "You mentioned cost. Nobody here has seen the bill.",
  ],
  // behavioral interview
  [
    "Your greatest weakness was not a hidden strength.",
    "The conflict you described had a reasonable ending.",
    "Your five-year plan did not mention us.",
    "You answered in STAR format. We wanted a comet.",
    "You have not failed enough, or you failed too much.",
    "You said we instead of I.",
    "You said I instead of we.",
    "You described a mistake. We wrote it down.",
    "You could not name a time you disagreed with yourself.",
    "You were honest about why you left.",
    "Your passion levels were within normal range.",
    "You asked us a question we could not answer.",
    "You did not cry at the mission statement.",
    "Your example was from work. We wanted sport.",
    "You paused to think. We do not do that here.",
    "You described a boundary. A healthy one.",
    "Your hobbies did not include our product.",
    "You spoke kindly of your last job. We found it odd.",
    "The panel could not agree on your handshake.",
    "You took the glass of water. It was a test.",
  ],
  // culture fit
  [
    "We are a family. You already have one.",
    "The team felt the vibes were slightly off.",
    "You seemed overqualified, and also underqualified.",
    "Your profile is impressive. We will keep it on file.",
    "You would not have enjoyed the ping-pong table.",
    "You did not laugh at the CTO's joke.",
    "You laughed at the CTO. It was not a joke.",
    "You do not drink enough oat milk.",
    "You asked about work-life balance, out loud.",
    "Your energy was not a ten, and it was 9 am.",
    "The office dog did not wag.",
    "You looked like someone who takes holidays.",
    "We wear many hats. You arrived with none.",
    "You would raise the bar, and we just painted it.",
    "You were not a rockstar, a ninja or a wizard.",
    "The team went quiet when you mentioned documentation.",
    "You had opinions about meetings.",
    "We wanted a fit. You were an improvement.",
    "You said no to Friday karaoke before we asked.",
    "Someone on the team has the same first name.",
  ],
];

// Lines not yet shown on this visit, per round.
const unseen = REASONS.map((): number[] => []);

/** The line for the next slip in `stage`: line 0 on the first rejection there,
 *  then the rest in random order, none twice until all twenty have shown. */
export function nextReason(stage: number): number {
  const bag = unseen[stage];
  if (!bag) return 0; // the final decision and the offer show no reason
  if (bag.length === 0) {
    bag.push(...Array(REASONS_PER_STAGE).keys());
    return bag.shift()!;
  }
  return bag.splice(Math.floor(Math.random() * bag.length), 1)[0];
}
