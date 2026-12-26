"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import type { Report, ReportError } from "@/lib/report";
import { Door } from "./door";
import { ReportView } from "./report-view";

type State =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "failed"; message: string }
  | { status: "done"; report: Report };

async function requestReport(url: string): Promise<State> {
  try {
    const response = await fetch("/api/evaluations", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ url }),
    });
    if (response.ok) return { status: "done", report: (await response.json()) as Report };
    const { error } = (await response.json()) as ReportError;
    return { status: "failed", message: error.message };
  } catch {
    return { status: "failed", message: "The evaluator did not answer. Check that it is running, then try again." };
  }
}

export function Evaluator() {
  const [state, setState] = useState<State>({ status: "idle" });
  const input = useRef<HTMLInputElement>(null);
  const loading = state.status === "loading";
  const failed = state.status === "failed";

  useEffect(() => {
    if (failed) input.current?.focus();
  }, [failed]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;
    const url = String(new FormData(event.currentTarget).get("url"));
    setState({ status: "loading" });
    setState(await requestReport(url));
  }

  return (
    <>
      <section className="intro" data-compact={state.status === "done"}>
        <div>
          <h1>Find the doors people push when they should pull</h1>
          <p>
            Norman Door opens a web page, finds every control, and shows you the ones whose looks
            mislead. It is named after the doors in Don Norman&rsquo;s{" "}
            <cite>The Design of Everyday Things</cite>.
          </p>
          <form onSubmit={submit}>
            <label htmlFor="url">Web page to evaluate</label>
            <div className="field">
              <input
                ref={input}
                id="url"
                name="url"
                type="text"
                inputMode="url"
                autoComplete="url"
                autoCapitalize="none"
                spellCheck={false}
                placeholder="example.com"
                required
                aria-invalid={failed}
                aria-describedby="form-status"
              />
              <button type="submit" aria-disabled={loading}>
                {loading ? "Evaluating…" : "Evaluate"}
              </button>
            </div>
            <p id="form-status" className="form-status" role="status" data-failed={failed}>
              {loading && "Opening the page and looking at its controls. This can take up to a minute."}
              {state.status === "failed" && state.message}
            </p>
          </form>
        </div>
        <Door trying={loading} />
      </section>
      {state.status === "done" && <ReportView report={state.report} />}
    </>
  );
}
