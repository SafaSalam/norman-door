import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { serveFixtures, type FixtureServer } from "../capture/testing/fixture-server";
import { evaluate, type Evaluation } from "../evaluate";

const page = (body: string) => `<!doctype html><title>Fixture</title>
<style>.star::after { content: " *" }</style>${body}`;

const GOOD = page(`
  <form>
    <label>Email <input type="email"></label>
    <label>Email or phone <input autocomplete="email"></label>
    <label>Email subject <input></label>
    <label>Phone number <input type="tel"></label>
    <label>Mobile <input inputmode="tel"></label>
    <label>Password <input type="password"></label>
    <label>Date of birth <input type="date"></label>
    <label>Start date <input aria-haspopup="dialog"></label>
    <label>End date <input readonly></label>
    <label>Age <input pattern="[0-9]+"></label>
    <label>Quantity <input type="number" min="1"></label>
    <label>Temperature <input type="number"></label>
    <label>Bio (up to 200 characters) <textarea maxlength="200"></textarea></label>
  </form>
  <form>
    <div><label for="a">Name *</label><input id="a" required></div>
    <div><label for="b" class="star">City</label><input id="b" required></div>
    <div><label for="c">Street</label><input id="c" required><small>Required</small></div>
    <div><label for="d">Country</label><select id="d" aria-required="true"><option>Any</select></div>
    <p>Notes are optional.</p>
  </form>
  <form><p>All fields are required.</p>
    <label>One <input required></label><label>Two <input required></label><label>Three <input required></label>
  </form>
  <form><label>User <input required></label><label>Code <input required></label></form>
`);

const BAD = page(`
  <form>
    <label>Your email address: <input id="email"></label>
    <label>Correo <input id="correo" autocomplete="section-a email"></label>
    <input id="unlabelled" name="userEmail">
    <input id="unnamed" name="phone_number">
    <label>Phone (mobile) <input id="phone"></label>
    <label>Password <input id="password" inputmode="text"></label>
    <label>Date of birth <input id="date"></label>
    <label>Start date <input id="hinted" placeholder="DD/MM/YYYY"></label>
    <label>Number of guests <input id="guests"></label>
    <label>Quantity <input id="quantity" type="number"></label>
    <label>Bio <textarea id="bio"></textarea> Maximum 200 characters</label>
  </form>
  <form>
    <div><label for="name">Name *</label><input id="name" required></div>
    <div><label for="city">City</label><input id="city" required></div>
    <div><label for="country">Country</label><select id="country" required><option>Any</select></div>
    <label><input type="checkbox" required> I agree</label>
  </form>
`);

let site: FixtureServer;
let good: Evaluation;
let bad: Evaluation;
let search: Evaluation;

beforeAll(async () => {
  site = await serveFixtures({
    "/good": GOOD,
    "/bad": BAD,
    "/search": page(`<form><input name="q" placeholder="Search products" required></form>`),
  });
  const options = {
    allowAddress: (address: string, port: number) => address === "127.0.0.1" && port === site.port,
    sandbox: process.getuid?.() !== 0,
  };
  [good, bad, search] = await Promise.all([
    evaluate(site.url("/good"), options),
    evaluate(site.url("/bad"), options),
    evaluate(site.url("/search"), options),
  ]);
}, 60_000);

afterAll(() => site.close());

const constraints = ({ findings }: Evaluation) => findings.filter((f) => f.principle === "constraints");
const result = ({ scorecard }: Evaluation) =>
  scorecard.principles.find((p) => p.principle === "constraints");

describe("checkConstraints", () => {
  it("finds nothing wrong when fields prevent mistakes", () => {
    expect(constraints(good)).toEqual([]);
    expect(result(good)).toMatchObject({ score: 100 });
  });

  it("reports each field that allows mistakes", () => {
    expect(constraints(bad).map((f) => [f.evidence.selector, f.ruleId, f.severity])).toEqual([
      ["#email", "constraints/wrong-input-type", "minor"],
      ["#correo", "constraints/wrong-input-type", "minor"],
      ["#unlabelled", "constraints/wrong-input-type", "minor"],
      ["#unnamed", "constraints/wrong-input-type", "minor"],
      ["#phone", "constraints/wrong-input-type", "minor"],
      ["#password", "constraints/wrong-input-type", "major"],
      ["#date", "constraints/wrong-input-type", "major"],
      ["#hinted", "constraints/wrong-input-type", "minor"],
      ["#guests", "constraints/wrong-input-type", "minor"],
      ["#quantity", "constraints/missing-limit", "minor"],
      ["#bio", "constraints/missing-limit", "cosmetic"],
      ["#city", "constraints/unmarked-required", "minor"],
      ["#country", "constraints/unmarked-required", "minor"],
    ]);
  });

  it("gives no score to a page with only a search box", () => {
    expect(result(search)).toEqual({ principle: "constraints", status: "not-evaluated" });
  });
});
