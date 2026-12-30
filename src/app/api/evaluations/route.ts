import { PageLoadError } from "@/lib/capture/errors";
import { evaluate, type EvaluateOptions } from "@/lib/evaluate";
import { judgeFromEnvironment } from "@/lib/judge";
import { toReport, type Report, type ReportError } from "@/lib/report";

function optionsFromEnvironment(): EvaluateOptions {
  return {
    sandbox: process.env.CHROMIUM_SANDBOX !== "off",
    allowAddress: process.env.ALLOW_PRIVATE_ADDRESSES === "true" ? () => true : undefined,
    judge: judgeFromEnvironment(),
  };
}

const failure = (status: number, message: string) =>
  Response.json({ error: { message } } satisfies ReportError, { status });

export async function POST(request: Request): Promise<Response> {
  const body: unknown = await request.json().catch(() => null);
  const url = body && typeof body === "object" && "url" in body ? body.url : null;
  if (typeof url !== "string") return failure(400, "Send a JSON body with a url");

  try {
    return Response.json(toReport(await evaluate(url, optionsFromEnvironment())) satisfies Report);
  } catch (error) {
    if (error instanceof PageLoadError) return failure(422, error.message);
    console.error(error);
    return failure(500, "The evaluator failed to run. Its server log has the details.");
  }
}
