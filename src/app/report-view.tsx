"use client";

import { useEffect, useRef, useState } from "react";
import type { Finding } from "@/lib/finding";
import { PRINCIPLES } from "@/lib/principles";
import type { Report } from "@/lib/report";
import { JUDGED_PRINCIPLES, RULE_NAMES } from "@/lib/rules";
import type { PrincipleScore } from "@/lib/scoring";

const count = (n: number, noun: string) => `${n} ${noun}${n === 1 ? "" : "s"}`;
const capitalise = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);

const listNames = (principles: readonly { name: string }[]) =>
  principles.map(({ name }) => name.toLowerCase()).join(", ");

export function ReportView({ report }: { report: Report }) {
  const { scorecard, findings, screenshot } = report;
  const [selected, setSelected] = useState<number | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const items = useRef<(HTMLButtonElement | null)[]>([]);
  const markers = useRef<(HTMLButtonElement | null)[]>([]);
  const evaluated = scorecard.principles.filter((p) => p.status === "evaluated");
  const unscored = PRINCIPLES.filter(({ id }) => !evaluated.some((p) => p.principle === id));
  const { judging } = report;
  // Judged principles go unscored for one shared reason. Measured ones have nothing to check.
  const unjudged =
    judging.status === "off" || judging.status === "failed"
      ? unscored.filter(({ id }) => JUDGED_PRINCIPLES.includes(id))
      : [];
  const nothingToCheck = unscored.filter((principle) => !unjudged.includes(principle));

  useEffect(() => heading.current?.focus(), []);

  function select(index: number, reveal: HTMLElement | null | undefined) {
    setSelected(index);
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    reveal?.scrollIntoView({ block: "center", behavior: still ? "instant" : "smooth" });
  }

  return (
    <article className="report">
      <header>
        <h2 ref={heading} tabIndex={-1}>
          {report.title || report.url}
        </h2>
        <p>
          <a href={report.url} rel="noreferrer" target="_blank">
            {report.url}
          </a>
        </p>
        {scorecard.overall !== null && (
          <p className="verdict">
            <strong>{scorecard.overall} out of 100</strong>, from {evaluated.length} of{" "}
            {PRINCIPLES.length} principles. {count(findings.length, "problem")} found in{" "}
            {count(report.controlCount, "control")}.
          </p>
        )}
        {report.controlsTruncated && (
          <p>The page has more controls than this. Only the first {report.controlCount} were checked.</p>
        )}
      </header>

      <section aria-labelledby="principles-heading">
        <h3 id="principles-heading">Scores by principle</h3>
        {evaluated.map((result) => (
          <PrincipleResult key={result.principle} result={result} />
        ))}
        <p className="unchecked">
          To check feedback, {report.tried.clicked} of {count(report.tried.clickable, "button")} were
          clicked and {count(report.tried.focused, "control")} focused with the keyboard. Links, form
          submissions and actions such as deleting or paying are never tried.
        </p>
        {nothingToCheck.length > 0 && (
          <p className="unchecked">
            Nothing to check on this page: {listNames(nothingToCheck)}.
          </p>
        )}
        {unjudged.length > 0 && (
          <p className="unchecked">
            Not checked: {listNames(unjudged)}.{" "}
            {judging.message ?? "These need an AI model, which is not set up on this server."}
          </p>
        )}
      </section>

      <section className="problems" aria-labelledby="problems-heading">
        <div>
          <h3 id="problems-heading">Problems, most severe first</h3>
          {findings.length === 0 ? (
            <p>
              No problems found. These checks cannot catch everything, so the page may still have some.
            </p>
          ) : (
            <ol className="findings">
              {findings.map((finding, index) => (
                <li key={index}>
                  <button
                    ref={(node) => {
                      items.current[index] = node;
                    }}
                    type="button"
                    aria-pressed={selected === index}
                    onClick={() => select(index, markers.current[index])}
                  >
                    <span className="number" data-severity={finding.severity}>
                      {index + 1}
                    </span>
                    <span>
                      <span className="severity">{capitalise(finding.severity)}</span>
                      <span className="message">{finding.message}</span>
                      <span>{finding.fix}</span>
                      {!isShown(finding, screenshot) && (
                        <span className="aside">Not visible in the screenshot.</span>
                      )}
                    </span>
                  </button>
                </li>
              ))}
            </ol>
          )}
        </div>
        <figure>
          <figcaption>
            {findings.length > 0 ? "Select a problem to find it on the page." : "The page as evaluated."}
            {screenshot.truncated && " The page is too large to show in full."}
          </figcaption>
          <div className="screenshot" role="region" aria-label="Screenshot of the page" tabIndex={0}>
            <div>
              {/* The image is a data URL made for this report, so there is nothing to optimise. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={screenshot.src}
                width={screenshot.width}
                height={screenshot.height}
                alt={`The page at ${report.url}`}
              />
              {findings.map(
                (finding, index) =>
                  isShown(finding, screenshot) && (
                    // Mouse shortcut only: the list offers the same action to keyboards and
                    // screen readers without adding a second tab stop for every problem.
                    <button
                      key={index}
                      ref={(node) => {
                        markers.current[index] = node;
                      }}
                      type="button"
                      className="marker"
                      data-severity={finding.severity}
                      data-selected={selected === index}
                      data-number={numberSide(finding, screenshot)}
                      tabIndex={-1}
                      aria-hidden
                      style={position(finding, screenshot)}
                      onClick={() => select(index, items.current[index])}
                    >
                      <span className="number" data-severity={finding.severity}>
                        {index + 1}
                      </span>
                    </button>
                  ),
              )}
            </div>
          </div>
        </figure>
      </section>
    </article>
  );
}

function PrincipleResult({ result }: { result: Extract<PrincipleScore, { status: "evaluated" }> }) {
  const { name, question } = PRINCIPLES.find((p) => p.id === result.principle)!;
  return (
    <div className="principle">
      <h4>
        {name}: {result.score} out of 100
      </h4>
      <p>{question}</p>
      {JUDGED_PRINCIPLES.includes(result.principle) && (
        <p className="judged">Judged by an AI model, so it can be wrong and can vary between runs.</p>
      )}
      {result.deductions.length > 0 && (
        <ul>
          {result.deductions.map(({ ruleId, count: times, points }) => (
            <li key={ruleId}>
              {RULE_NAMES[ruleId] ?? ruleId}: {count(times, "problem")}, {formatPoints(points)} lost
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function formatPoints(points: number): string {
  const rounded = Math.round(points * 10) / 10;
  return `${rounded} ${rounded === 1 ? "point" : "points"}`;
}

function isShown({ evidence: { box } }: Finding, { width, height }: Report["screenshot"]): boolean {
  return box.width > 0 && box.height > 0 && box.x < width && box.y < height;
}

function position({ evidence: { box } }: Finding, { width, height }: Report["screenshot"]) {
  const percent = (value: number, total: number) => `${(value / total) * 100}%`;
  const left = Math.max(0, box.x);
  const top = Math.max(0, box.y);
  return {
    left: percent(left, width),
    top: percent(top, height),
    width: percent(Math.min(width, box.x + box.width) - left, width),
    height: percent(Math.min(height, box.y + box.height) - top, height),
  };
}

/** Where a marker's number fits without being cut off by the edge of the screenshot. */
function numberSide({ evidence: { box } }: Finding, { width }: Report["screenshot"]) {
  const room = width * 0.08;
  if (box.x >= room) return "left";
  return box.x + box.width <= width - room ? "right" : "inside";
}
