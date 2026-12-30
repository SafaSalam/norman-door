import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import type { Capture } from "../capture";
import { SEVERITIES, type Finding } from "../finding";
import type { PrincipleId } from "../principles";
import { buildPrompt, JUDGED_RULES, listControls, SYSTEM_PROMPT, type JudgedRule, type ListedControl } from "./prompt";

export const MODEL = "claude-opus-5-6";
const TIMEOUT_MS = 120_000;
const MAX_TEXT = 400;

export type Judgement =
  | { status: "done"; findings: Finding[] }
  /** The page has no controls to point to. */
  | { status: "nothing-to-judge" }
  /** `message` is safe to show to the person who asked for the evaluation. */
  | { status: "failed"; message: string };

export type Judge = (capture: Capture, signal?: AbortSignal) => Promise<Judgement>;

const Output = z.object({
  findings: z.array(
    z.object({
      rule: z.enum(Object.keys(JUDGED_RULES) as [JudgedRule, ...JudgedRule[]]),
      control: z.int(),
      severity: z.enum(SEVERITIES),
      message: z.string(),
      fix: z.string(),
    }),
  ),
});
type Output = z.infer<typeof Output>;

/** Keeps only findings about a control that was really on the list, once per rule and control. */
function toFindings(output: Output, listed: readonly ListedControl[]): Finding[] {
  const controls = new Map(listed.map(({ id, control }) => [id, control]));
  const seen = new Set<string>();
  return output.findings.flatMap(({ rule, control: id, severity, message, fix }): Finding[] => {
    const control = controls.get(id);
    const key = `${rule} ${id}`;
    if (!control || !message.trim() || seen.has(key)) return [];
    seen.add(key);
    return [
      {
        ruleId: rule,
        principle: rule.split("/")[0] as PrincipleId,
        severity,
        message: message.trim().slice(0, MAX_TEXT),
        fix: fix.trim().slice(0, MAX_TEXT),
        evidence: { selector: control.selector, box: control.box },
      },
    ];
  });
}

const failed = (message: string): Judgement => ({ status: "failed", message });

function explain(error: unknown): Judgement {
  if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) {
    return failed("The Claude API did not accept this server's key.");
  }
  if (error instanceof Anthropic.RateLimitError) {
    return failed("The Claude API's rate limit was reached. Try again in a few minutes.");
  }
  if (error instanceof Anthropic.APIConnectionError) {
    return failed("The Claude API could not be reached in time.");
  }
  return failed("The AI model could not judge this page.");
}

/**
 * Judges the principles that cannot be measured, using a vision model. It never throws, so that a
 * problem with the model does not cost people the measured results.
 */
export function createJudge(client: Anthropic): Judge {
  return async (capture, signal) => {
    const listed = listControls(capture.controls);
    if (!listed.some(({ control }) => control.visible)) return { status: "nothing-to-judge" };
    try {
      const content = buildPrompt(capture, listed);
      const request = () =>
        client.beta.messages.parse(
          {
            model: MODEL,
            max_tokens: 16_000,
            system: SYSTEM_PROMPT,
            messages: [{ role: "user", content }],
            output_config: { effort: "medium", format: betaZodOutputFormat(Output) },
            // If a safety filter wrongly declines a page, another model answers instead.
            betas: ["server-side-fallback-2026-07-01"],
            fallbacks: "default",
          },
          { signal, timeout: TIMEOUT_MS, maxRetries: 1 },
        );
      let response = await request();
      // The model occasionally fails to match the schema, and asking again usually works.
      if (response.stop_reason === "schema_enforcement_failed") response = await request();

      if (response.stop_reason === "refusal") {
        return failed("The AI model declined to judge this page.");
      }
      if (response.stop_reason !== "end_turn" || !response.parsed_output) {
        console.error(`The judge stopped without a usable answer: ${response.stop_reason}`);
        return failed("The AI model did not give a usable answer.");
      }
      return { status: "done", findings: toFindings(response.parsed_output, listed) };
    } catch (error) {
      if (!signal?.aborted) console.error(error);
      return explain(error);
    }
  };
}

/** A judge if this server has been set up to use the Claude API, which costs money per page. */
export function judgeFromEnvironment(env: NodeJS.ProcessEnv = process.env): Judge | undefined {
  if (env.AI_CHECKS === "off") return undefined;
  // "on" is for sign-ins that the SDK finds by itself, such as `ant auth login`.
  return env.ANTHROPIC_API_KEY || env.AI_CHECKS === "on" ? createJudge(new Anthropic()) : undefined;
}
