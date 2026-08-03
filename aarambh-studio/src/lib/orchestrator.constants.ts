/**
 * The flow rules, as constants.
 *
 * They live in their own module — with no `server-only` import and no
 * dependency on the AI core — for two reasons. Tests can read them without
 * standing up a model client, and anyone changing the pacing of the session
 * has one small file to open rather than a five-hundred-line orchestrator.
 *
 * That these are constants at all is the point. Each is a decision a human
 * made, in code, that a model cannot revise at runtime.
 */

/** Below this, the critic sends the campaign back to the marketer. */
export const APPROVE_THRESHOLD = 75;

/**
 * One. Not "until the critic is happy".
 *
 * The session is forty-five minutes long, so the ceiling is low — but the
 * lesson is that there *is* a ceiling, decided here rather than by the model
 * that keeps finding new things to complain about. A loop with no limit is how
 * you burn a token budget at three in the morning.
 */
export const MAX_REVISION_ROUNDS = 1;

/** The gate countdown. Long enough for a show of hands, short enough to move. */
export const GATE_SECONDS = 90;

/** Her starting capital, in rupees. */
export const STARTING_CAPITAL_INR = 400_000;
