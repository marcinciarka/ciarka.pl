// The rejection slip: what a run ended on, packed into a short string that
// travels in the page URL (?slip=...).
//
// The checksum only stops someone editing the number by hand. The salt ships
// in the bundle, so anyone who reads the source can mint any slip. There is no
// server to hold a secret, and nothing here is worth forging.

import { MAX_SCORE, STAGES, STAGE_GATE, STAGE_OFFER } from "./course";
import { REASONS_PER_STAGE } from "./reasons";

/** `reason` picks a line from the round's list in reasons.ts. A slip for the
 *  final decision or an offer carries one too, and nothing reads it. */
export type Slip = { stage: number; score: number; reason: number };

function checksum(body: string): string {
  // FNV-1a, 32 bit.
  let hash = 0x811c9dc5;
  for (const char of `${body}|ciarka.pl/hiring`) {
    hash = Math.imul(hash ^ char.charCodeAt(0), 0x01000193);
  }
  return (hash >>> 0).toString(36);
}

export function encodeSlip({ stage, score, reason }: Slip): string {
  const body = `${stage}.${score}.${reason}`;
  return `${body}.${checksum(body)}`;
}

export function decodeSlip(text: string | null): Slip | null {
  const match = /^(\d{1,2})\.(\d{1,8})\.(\d{1,2})\.([0-9a-z]+)$/.exec(
    text ?? "",
  );
  if (!match) return null;
  const [stage, score, reason] = match.slice(1, 4).map(Number);
  if (checksum(`${stage}.${score}.${reason}`) !== match[4]) return null;
  if (stage > STAGE_OFFER || score > MAX_SCORE || reason >= REASONS_PER_STAGE) {
    return null;
  }
  return { stage, score, reason };
}

/** "at system design", "at the final decision", for the slip and the email. */
export function stageName(stage: number): string {
  if (stage === STAGE_OFFER) return "all six rounds";
  if (stage === STAGE_GATE) return "the final decision";
  return STAGES[stage].label;
}

export function slipLine({ stage, score }: Slip): string {
  const points = score.toLocaleString("en-US");
  return stage === STAGE_OFFER
    ? `Cleared all six rounds with ${points} points`
    : `Rejected at ${stageName(stage)} with ${points} points`;
}
